/**
 * Coletor de dados oficiais do IBGE para o município (API de agregados do SIDRA, v3).
 *
 * Conferido em 09/12/2026, no navegador, para Gravataí (4309209):
 *  - GET https://servicodados.ibge.gov.br/api/v3/agregados/{tabela}/periodos/{periodos}/variaveis/{variavel}
 *    ?localidades=N6[{codigo}] devolve uma lista de variáveis, cada uma com
 *    { id, variavel, unidade, resultados: [{ classificacoes: [], series: [{ localidade, serie }] }] },
 *    em que `serie` é um objeto ano → valor em texto ("275432"; "468.288" com ponto decimal).
 *  - Tabela 6579, variável 9324: população residente estimada (Pessoas), 2001–2026, sem os anos de
 *    censo/contagem.
 *  - Tabela 4714 (Censo 2022): 93 população residente (Pessoas), 6318 área da unidade territorial
 *    (Quilômetros quadrados), 614 densidade demográfica (Habitante por quilômetro quadrado).
 *  - Tabela 5938, variável 37: PIB a preços correntes (Mil Reais), 2021–2023 no dia da conferência.
 *
 * A API é aberta, sem chave. Valores ausentes no SIDRA vêm como "-", "..", "..." ou "X" e são ignorados.
 */
import type { CollectedRecord, Collector, CollectorContext } from "./types";

export const IBGE_AGREGADOS_URL = "https://servicodados.ibge.gov.br/api/v3/agregados";

export interface IbgeSeriesSpec {
  /** Chave do indicador gravado no portal. */
  key: string;
  tabela: number;
  variavel: number;
  /** Multiplicador para a unidade gravada (Mil Reais → reais). */
  scale?: number;
  unit: string;
  label: string;
}

export const IBGE_SERIES: IbgeSeriesSpec[] = [
  {
    key: "ibge.populacao.estimativa",
    tabela: 6579,
    variavel: 9324,
    unit: "pessoas",
    label: "População residente estimada",
  },
  {
    key: "ibge.populacao.censo",
    tabela: 4714,
    variavel: 93,
    unit: "pessoas",
    label: "População residente (Censo)",
  },
  { key: "ibge.area", tabela: 4714, variavel: 6318, unit: "km²", label: "Área do município" },
  {
    key: "ibge.densidade",
    tabela: 4714,
    variavel: 614,
    unit: "hab/km²",
    label: "Densidade demográfica",
  },
  {
    key: "ibge.pib",
    tabela: 5938,
    variavel: 37,
    scale: 1000,
    unit: "BRL",
    label: "PIB a preços correntes",
  },
];

export interface IbgeSeriesDocument {
  key: string;
  label: string;
  unit: string;
  tabela: number;
  variavel: number;
  /** Nome e unidade como a API informa. */
  variavelNome: string;
  unidadeFonte: string;
  localidade: string;
  /** Ano → valor já na unidade do portal. Anos sem valor publicado ficam de fora. */
  valores: Record<string, number>;
}

export class IbgeFormatError extends Error {}

export function ibgeSeriesUrl(spec: Pick<IbgeSeriesSpec, "tabela" | "variavel">, ibge: string) {
  return `${IBGE_AGREGADOS_URL}/${spec.tabela}/periodos/all/variaveis/${spec.variavel}?localidades=N6[${ibge}]`;
}

/** Converte o valor em texto do SIDRA; símbolos de ausência viram null. */
export function parseIbgeValue(v: unknown): number | null {
  if (typeof v !== "string" || !/^-?\d+(\.\d+)?$/.test(v.trim())) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
}

export function parseIbgeSeries(
  body: unknown,
  spec: IbgeSeriesSpec,
  ibge: string,
): IbgeSeriesDocument {
  const vars = Array.isArray(body) ? (body as Record<string, unknown>[]) : null;
  const v = vars?.find((x) => String(x?.id) === String(spec.variavel));
  if (!v) throw new IbgeFormatError(`Variável ${spec.variavel} ausente na tabela ${spec.tabela}.`);
  const resultados = Array.isArray(v.resultados) ? (v.resultados as Record<string, unknown>[]) : [];
  const series = resultados.flatMap((r) =>
    Array.isArray(r.series) ? (r.series as Record<string, unknown>[]) : [],
  );
  const s = series.find(
    (x) => String((x.localidade as { id?: unknown } | undefined)?.id ?? "") === ibge,
  );
  if (!s || typeof s.serie !== "object" || s.serie === null) {
    throw new IbgeFormatError(
      `Série de ${ibge} ausente na tabela ${spec.tabela}/${spec.variavel}.`,
    );
  }
  const valores: Record<string, number> = {};
  for (const [ano, raw] of Object.entries(s.serie as Record<string, unknown>)) {
    if (!/^\d{4}$/.test(ano)) continue;
    const n = parseIbgeValue(raw);
    if (n !== null) valores[ano] = Math.round(n * (spec.scale ?? 1) * 1000) / 1000;
  }
  const loc = s.localidade as { nome?: unknown } | undefined;
  return {
    key: spec.key,
    label: spec.label,
    unit: spec.unit,
    tabela: spec.tabela,
    variavel: spec.variavel,
    variavelNome: String(v.variavel ?? ""),
    unidadeFonte: String(v.unidade ?? ""),
    localidade: String(loc?.nome ?? ibge),
    valores,
  };
}

async function fetchSeries(ctx: CollectorContext, spec: IbgeSeriesSpec, ibge: string) {
  const url = ibgeSeriesUrl(spec, ibge);
  const res = await ctx.fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`IBGE respondeu ${res.status} em ${spec.tabela}/${spec.variavel}.`);
  return { url, doc: parseIbgeSeries(await res.json(), spec, ibge) };
}

export const ibgeAgregadosCollector: Collector<IbgeSeriesDocument> = {
  key: "ibge.agregados",
  sourceSlug: "ibge",
  agent: "indicadores",
  description:
    "População estimada, Censo 2022 (população, área, densidade) e PIB do município na API de agregados do IBGE.",
  minRequestIntervalMs: 1_000,
  async run(ctx) {
    const ibge = String(ctx.config?.ibgeCode ?? "");
    if (!/^\d{7}$/.test(ibge)) throw new Error("Configuração sem ibgeCode de 7 dígitos.");
    const records: CollectedRecord<IbgeSeriesDocument>[] = [];
    const warnings: string[] = [];
    for (const spec of IBGE_SERIES) {
      try {
        const { url, doc } = await fetchSeries(ctx, spec, ibge);
        if (Object.keys(doc.valores).length === 0) {
          warnings.push(`${spec.label}: a fonte não trouxe valores.`);
          continue;
        }
        records.push({
          externalId: `ibge:${ibge}:${spec.tabela}:${spec.variavel}`,
          url,
          title: `${doc.localidade}: ${spec.label} (IBGE, tabela ${spec.tabela})`,
          data: doc,
        });
      } catch (e) {
        if (e instanceof IbgeFormatError) throw e;
        warnings.push(`${spec.label}: ${(e as Error).message}`);
      }
    }
    if (records.length === 0) {
      throw new Error(`Nenhuma série do IBGE coletada. ${warnings.join(" ")}`);
    }
    return { records, warnings };
  },
};
