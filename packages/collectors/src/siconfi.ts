/**
 * Coletor do SICONFI (Tesouro Nacional), API de dados abertos.
 *
 * Referências usadas (a página oficial de documentação é renderizada por JavaScript e não traz
 * os detalhes em texto):
 *  - URL base e paginação: pacote R "tesouror" (CRAN), R/utils.R — siconfi_base_url() e ords_fetch_all():
 *    resposta com items, hasMore, offset, limit; próxima página com offset = offset + limit.
 *  - Endpoint /rreo: an_exercicio, nr_periodo (1 a 6), co_tipo_demonstrativo ("RREO"),
 *    no_anexo (ex.: "RREO-Anexo 01"), id_ente (código IBGE). Campos: exercicio, demonstrativo,
 *    periodo, periodicidade, instituicao, cod_ibge, uf, populacao, anexo, rotulo, coluna,
 *    cod_conta, conta, valor.
 * A primeira coleta real no VPS confirma essas premissas; se a resposta vier em outro formato,
 * o coletor falha com mensagem clara em vez de gravar dados errados.
 */
import type { Collector, CollectorContext } from "./types";

export const SICONFI_BASE_URL = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt";
/** Anexo 01 (balanço orçamentário: receitas) e Anexo 02 (despesas por função e subfunção). */
export const RREO_DEFAULT_ANEXOS = ["RREO-Anexo 01", "RREO-Anexo 02"];

export interface SiconfiRreoRow {
  exercicio: number;
  demonstrativo?: string;
  periodo: number;
  periodicidade?: string;
  instituicao?: string;
  cod_ibge: number | string;
  uf?: string;
  populacao?: number;
  anexo: string;
  rotulo?: string;
  coluna: string;
  cod_conta?: string;
  conta: string;
  valor: number | null;
}

interface OrdsPage<T> {
  items?: T[];
  hasMore?: boolean;
  offset?: number;
  limit?: number;
}

export class SiconfiFormatError extends Error {}

/** Busca todas as páginas de um endpoint ORDS (items/hasMore/offset/limit). */
export async function fetchOrdsAll<T>(
  ctx: Pick<CollectorContext, "fetch">,
  url: string,
  params: Record<string, string | number>,
  opts: { maxPages?: number } = {},
): Promise<{ items: T[]; firstUrl: string }> {
  const items: T[] = [];
  const base = new URLSearchParams(
    Object.entries(params).map(([k, v]): [string, string] => [k, String(v)]),
  );
  const firstUrl = `${url}?${base}`;
  let next = firstUrl;
  for (let page = 0; page < (opts.maxPages ?? 100); page++) {
    const res = await ctx.fetch(next, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(
        `SICONFI respondeu HTTP ${res.status} em ${next}: ${(await res.text().catch(() => "")).slice(0, 300)}`,
      );
    }
    const body = (await res.json()) as OrdsPage<T>;
    if (!Array.isArray(body.items)) {
      throw new SiconfiFormatError(`Resposta do SICONFI sem "items" em ${next}.`);
    }
    items.push(...body.items);
    if (!body.hasMore || body.items.length === 0) return { items, firstUrl };
    if (typeof body.offset !== "number" || typeof body.limit !== "number") {
      throw new SiconfiFormatError(`Resposta paginada sem offset/limit em ${next}.`);
    }
    const qs = new URLSearchParams(base);
    qs.set("offset", String(body.offset + body.limit));
    next = `${url}?${qs}`;
  }
  throw new Error(`SICONFI: limite de páginas atingido em ${url}.`);
}

export function validateRreoRows(rows: unknown[], ibge: string): SiconfiRreoRow[] {
  return rows.map((r, i) => {
    const row = r as Partial<SiconfiRreoRow>;
    for (const f of ["exercicio", "periodo", "cod_ibge", "anexo", "coluna", "conta"] as const) {
      if (row[f] === undefined || row[f] === null) {
        throw new SiconfiFormatError(`Linha ${i + 1} do relatório sem o campo "${f}".`);
      }
    }
    if (String(row.cod_ibge) !== ibge) {
      throw new SiconfiFormatError(
        `Linha ${i + 1} do relatório é de outro ente (${row.cod_ibge}).`,
      );
    }
    return row as SiconfiRreoRow;
  });
}

export interface SiconfiRreoDocument {
  ente: string;
  exercicio: number;
  periodo: number;
  anexo: string;
  rows: SiconfiRreoRow[];
}

export const siconfiRreoCollector: Collector<SiconfiRreoDocument> = {
  key: "siconfi.rreo",
  sourceSlug: "siconfi",
  agent: "financeiro",
  description:
    "Relatório Resumido da Execução Orçamentária (RREO) do município, por bimestre, no SICONFI. Guarda as linhas oficiais com versões.",
  minRequestIntervalMs: 2_000,
  async run(ctx) {
    const ibge = String(ctx.config?.ibgeCode ?? "");
    if (!/^\d{7}$/.test(ibge)) throw new Error("Configuração sem ibgeCode de 7 dígitos.");
    const anexos = Array.isArray(ctx.config?.anexos)
      ? (ctx.config.anexos as unknown[]).map(String)
      : RREO_DEFAULT_ANEXOS;
    const now = ctx.now?.() ?? new Date();
    const year = now.getUTCFullYear();
    // Exercício atual e anterior: os entes retificam relatórios já entregues.
    const years = Array.isArray(ctx.config?.exercicios)
      ? (ctx.config.exercicios as unknown[]).map(Number)
      : [year - 1, year];
    const records = [];
    for (const exercicio of years) {
      for (let periodo = 1; periodo <= 6; periodo++) {
        if (exercicio === year && periodo > Math.ceil((now.getUTCMonth() + 1) / 2)) break;
        for (const anexo of anexos) {
          const { items, firstUrl } = await fetchOrdsAll<unknown>(ctx, `${SICONFI_BASE_URL}/rreo`, {
            an_exercicio: exercicio,
            nr_periodo: periodo,
            co_tipo_demonstrativo: "RREO",
            no_anexo: anexo,
            id_ente: ibge,
          });
          if (items.length === 0) continue; // ainda não entregue pelo município
          const rows = validateRreoRows(items, ibge);
          records.push({
            externalId: `rreo:${exercicio}:${periodo}:${anexo}`,
            url: firstUrl,
            title: `RREO ${exercicio}, ${periodo}º bimestre — ${anexo}`,
            data: { ente: ibge, exercicio, periodo, anexo, rows },
          });
        }
      }
    }
    return { records, nextCursor: null };
  },
};

/*
 * RGF (Relatório de Gestão Fiscal) do Poder Executivo municipal. Parâmetros e formato conferidos na resposta real
 * de Gravataí (2025, 3º quadrimestre): GET /rgf com an_exercicio, in_periodicidade (Q = quadrimestral; municípios
 * pequenos podem optar por S = semestral), nr_periodo, co_tipo_demonstrativo=RGF, no_anexo, co_esfera=M,
 * co_poder=E e id_ente. Anexo 01 = despesa com pessoal; Anexo 02 = dívida consolidada.
 */
export const RGF_DEFAULT_ANEXOS = ["RGF-Anexo 01", "RGF-Anexo 02"];

export interface SiconfiRgfDocument {
  ente: string;
  exercicio: number;
  periodo: number;
  periodicidade: "Q" | "S";
  anexo: string;
  rows: SiconfiRreoRow[];
}

export const siconfiRgfCollector: Collector<SiconfiRgfDocument> = {
  key: "siconfi.rgf",
  sourceSlug: "siconfi",
  agent: "financeiro",
  description:
    "Relatório de Gestão Fiscal (RGF) da Prefeitura no SICONFI: despesa com pessoal e dívida consolidada, por quadrimestre. Guarda as linhas oficiais com versões.",
  minRequestIntervalMs: 2_000,
  async run(ctx) {
    const ibge = String(ctx.config?.ibgeCode ?? "");
    if (!/^\d{7}$/.test(ibge)) throw new Error("Configuração sem ibgeCode de 7 dígitos.");
    const periodicidade: "Q" | "S" = ctx.config?.periodicidade === "S" ? "S" : "Q";
    const months = periodicidade === "Q" ? 4 : 6;
    const anexos = Array.isArray(ctx.config?.anexos)
      ? (ctx.config.anexos as unknown[]).map(String)
      : RGF_DEFAULT_ANEXOS;
    const now = ctx.now?.() ?? new Date();
    const year = now.getUTCFullYear();
    const years = Array.isArray(ctx.config?.exercicios)
      ? (ctx.config.exercicios as unknown[]).map(Number)
      : [year - 1, year];
    const records = [];
    for (const exercicio of years) {
      for (let periodo = 1; periodo <= 12 / months; periodo++) {
        // Só períodos já encerrados no ano corrente.
        if (exercicio === year && periodo * months > now.getUTCMonth()) break;
        for (const anexo of anexos) {
          const { items, firstUrl } = await fetchOrdsAll<unknown>(ctx, `${SICONFI_BASE_URL}/rgf`, {
            an_exercicio: exercicio,
            in_periodicidade: periodicidade,
            nr_periodo: periodo,
            co_tipo_demonstrativo: "RGF",
            no_anexo: anexo,
            co_esfera: "M",
            co_poder: "E",
            id_ente: ibge,
          });
          if (items.length === 0) continue; // ainda não entregue
          const rows = validateRreoRows(items, ibge);
          records.push({
            externalId: `rgf:${exercicio}:${periodo}:${anexo}`,
            url: firstUrl,
            title: `RGF ${exercicio}, ${periodo}º ${periodicidade === "Q" ? "quadrimestre" : "semestre"} — ${anexo}`,
            data: { ente: ibge, exercicio, periodo, periodicidade, anexo, rows },
          });
        }
      }
    }
    return { records, nextCursor: null };
  },
};
