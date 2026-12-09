/**
 * Coletores das APIs oficiais de dados abertos do Portal da Transparência da Prefeitura de Gravataí
 * (Atende.Net), publicadas pelo próprio portal no grupo "Acesso à Informação > API Dados Abertos".
 *
 * Conferido em 09/12/2026, no navegador do mantenedor (documentação das APIs no portal):
 *  - robots.txt de gravatai.atende.net proíbe /recurso*, /ged/*, `?rot=`, `?aca=`, `?processo=` e `?file=`,
 *    com Crawl-delay de 10 s. Os caminhos /api/... não são proibidos. As telas de consulta dos itens
 *    (ex.: /transparencia/item/obras) pedem verificação anti-robô e NÃO são lidas.
 *  - Contabilidade: GET https://gravatai.atende.net/api/WCPDadosAbertos/despesas?dataInicial=DD/MM/AAAA
 *    &dataFinal=DD/MM/AAAA (datas no mesmo exercício). Resposta documentada:
 *    {"status":"ok","retorno":[{orgaoCodigo, orgaoDescricao, unidadeCodigo, unidadeDescricao, fonteRecurso,
 *    fonteRecursoDescricao, cpfCnpjCredor, nomeCredor, valorEmpenhado, valorAnulado, valorLiquidado,
 *    valorRetido, valorPago}]}, valores em texto com ponto decimal ("1041396.59").
 *  - Pessoal: GET https://gravatai.atende.net/api/transparencia-pessoal-funcionarios?tipoBusca=1&pagina=N.
 *    Resposta documentada: {"registros":[{entidade, matricula, nome, cpf (mascarado), situacao, admissao,
 *    regime, classificacao, formaInvestidura, centroCusto, localTrabalho, cargo, funcao, nivel,
 *    salarioBase ("5.000,00"), horario, horasMensais, horasSemanais}], paginaAtual, totalPaginas,
 *    totalRegistros}.
 *  - A API de Suprimentos não tem endpoints ativos para a Prefeitura.
 *
 * A resposta real ainda precisa ser conferida no VPS (`pnpm coletar atende.despesas`): o formato acima é o
 * da documentação. Qualquer diferença para a coleta com erro de formato, sem gravar nada.
 *
 * Dados pessoais: credor pessoa física (CPF) nunca é gravado; os valores pagos a pessoas físicas entram
 * somados por órgão, unidade e fonte, só com a quantidade de credores. Do quadro de pessoal só se grava o
 * total por cargo, lotação, regime e classificação e o salário base (mínimo, mediana e máximo) de cada
 * cargo: nome, matrícula, CPF e horário não saem da memória do coletor.
 */
import { isAllowed, parseRobots } from "./robots";
import { USER_AGENT } from "./http";
import type { CollectedRecord, Collector, CollectorContext } from "./types";

export const ATENDE_DEFAULT_PORTAL = "https://gravatai.atende.net";
export const ATENDE_DESPESAS_PATH = "/api/WCPDadosAbertos/despesas";
export const ATENDE_PESSOAL_PATH = "/api/transparencia-pessoal-funcionarios";
/** Crawl-delay do robots.txt do portal (conferido em 09/12/2026). */
export const ATENDE_CRAWL_DELAY_MS = 10_000;

export class AtendeFormatError extends Error {}

function portalOf(ctx: CollectorContext) {
  const p = String(ctx.config?.portal ?? ATENDE_DEFAULT_PORTAL).replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.atende\.net$/.test(p)) {
    throw new Error(`Portal Atende.Net inválido na configuração: ${p}`);
  }
  return p;
}

/** Lê o robots.txt a cada execução e interrompe se o caminho da API passar a ser proibido. */
export async function checkAtendeRobots(ctx: CollectorContext, portal: string, path: string) {
  const res = await ctx.fetch(`${portal}/robots.txt`, { headers: { Accept: "text/plain" } });
  if (res.status >= 500) throw new Error(`robots.txt de ${portal} respondeu HTTP ${res.status}.`);
  if (!res.ok) return;
  const text = await res.text();
  if (/<html/i.test(text)) return;
  if (!isAllowed(parseRobots(text, USER_AGENT), path)) {
    throw new Error(`robots.txt de ${portal} não permite ${path}; coleta interrompida.`);
  }
}

/**
 * Valor monetário em texto. Aceita ponto decimal ("1041396.59") e o formato brasileiro
 * ("1.041.396,59"); vazio ou inválido vira null.
 */
export function parseAtendeMoney(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.trim().replace(/^R\$\s*/, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Data DD/MM/AAAA no fuso de Brasília. */
export function atendeDate(d: Date) {
  const br = new Date(d.getTime() - 3 * 3600 * 1000);
  return `${pad(br.getUTCDate())}/${pad(br.getUTCMonth() + 1)}/${br.getUTCFullYear()}`;
}

// ---------------------------------------------------------------------------------------------
// Despesas por credor
// ---------------------------------------------------------------------------------------------

export interface AtendeExpenseLine {
  orgaoCodigo: string;
  orgao: string;
  unidadeCodigo: string;
  unidade: string;
  fonteRecurso: string;
  fonteRecursoDescricao: string;
  empenhado: number;
  anulado: number;
  liquidado: number;
  retido: number;
  pago: number;
}

/** Documento gravado por exercício e credor (ou o grupo das pessoas físicas). */
export interface AtendeCreditorDocument {
  ano: number;
  /** Data final consultada (DD/MM/AAAA): os valores são acumulados do ano até ela. */
  ate: string;
  /** CNPJ só com dígitos; null no grupo das pessoas físicas. */
  cnpj: string | null;
  /** Nome do credor; no grupo das pessoas físicas, "Pessoas físicas". */
  nome: string;
  /** Quantidade de credores pessoas físicas somados (só no grupo "pf"). */
  credoresPessoaFisica?: number;
  linhas: AtendeExpenseLine[];
}

interface RawExpense {
  orgaoCodigo?: unknown;
  orgaoDescricao?: unknown;
  unidadeCodigo?: unknown;
  unidadeDescricao?: unknown;
  fonteRecurso?: unknown;
  fonteRecursoDescricao?: unknown;
  cpfCnpjCredor?: unknown;
  nomeCredor?: unknown;
  valorEmpenhado?: unknown;
  valorAnulado?: unknown;
  valorLiquidado?: unknown;
  valorRetido?: unknown;
  valorPago?: unknown;
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

/** Lê a resposta de /despesas e agrupa por credor. CPF nunca sai daqui. */
export function parseAtendeExpenses(body: unknown, ano: number, ate: string) {
  const b = body as { status?: unknown; retorno?: unknown } | null;
  if (!b || typeof b !== "object") throw new AtendeFormatError("Resposta de despesas não é JSON.");
  if (str(b.status).toLowerCase() !== "ok") {
    const msg = typeof b.retorno === "string" ? b.retorno : JSON.stringify(b.retorno ?? null);
    throw new AtendeFormatError(
      `API de despesas respondeu status "${str(b.status)}": ${msg.slice(0, 200)}`,
    );
  }
  if (!Array.isArray(b.retorno))
    throw new AtendeFormatError("Resposta de despesas sem lista em retorno.");

  const byCreditor = new Map<string, AtendeCreditorDocument>();
  const pfByLine = new Map<string, { line: AtendeExpenseLine; cpfs: Set<string> }>();
  let ignored = 0;
  for (const raw of b.retorno as RawExpense[]) {
    const values = {
      empenhado: parseAtendeMoney(raw.valorEmpenhado),
      anulado: parseAtendeMoney(raw.valorAnulado) ?? 0,
      liquidado: parseAtendeMoney(raw.valorLiquidado),
      retido: parseAtendeMoney(raw.valorRetido) ?? 0,
      pago: parseAtendeMoney(raw.valorPago),
    };
    const orgaoCodigo = str(raw.orgaoCodigo);
    const unidadeCodigo = str(raw.unidadeCodigo);
    if (
      !orgaoCodigo ||
      !unidadeCodigo ||
      values.empenhado === null ||
      values.liquidado === null ||
      values.pago === null
    ) {
      throw new AtendeFormatError(
        `Linha de despesa sem órgão, unidade ou valores (campos: ${Object.keys(raw ?? {}).join(", ")}).`,
      );
    }
    const line: AtendeExpenseLine = {
      orgaoCodigo,
      orgao: str(raw.orgaoDescricao),
      unidadeCodigo,
      unidade: str(raw.unidadeDescricao),
      fonteRecurso: str(raw.fonteRecurso),
      fonteRecursoDescricao: str(raw.fonteRecursoDescricao),
      empenhado: values.empenhado,
      anulado: values.anulado,
      liquidado: values.liquidado,
      retido: values.retido,
      pago: values.pago,
    };
    const doc = str(raw.cpfCnpjCredor).replace(/\D/g, "");
    if (doc.length === 14) {
      const current = byCreditor.get(doc) ?? {
        ano,
        ate,
        cnpj: doc,
        nome: str(raw.nomeCredor) || doc,
        linhas: [],
      };
      current.linhas.push(line);
      byCreditor.set(doc, current);
    } else if (doc.length === 11) {
      const k = `${orgaoCodigo}|${unidadeCodigo}|${line.fonteRecurso}`;
      const agg = pfByLine.get(k);
      if (!agg) pfByLine.set(k, { line: { ...line }, cpfs: new Set([doc]) });
      else {
        agg.cpfs.add(doc);
        for (const f of ["empenhado", "anulado", "liquidado", "retido", "pago"] as const) {
          agg.line[f] = Math.round((agg.line[f] + line[f]) * 100) / 100;
        }
      }
    } else {
      ignored++;
    }
  }
  const docs = [...byCreditor.values()].map((d) => ({ ...d, linhas: sortLines(d.linhas) }));
  if (pfByLine.size > 0) {
    const all = new Set<string>();
    for (const v of pfByLine.values()) for (const c of v.cpfs) all.add(c);
    docs.push({
      ano,
      ate,
      cnpj: null,
      nome: "Pessoas físicas",
      credoresPessoaFisica: all.size,
      linhas: sortLines([...pfByLine.values()].map((v) => v.line)),
    });
  }
  return { docs, ignored };
}

function sortLines(lines: AtendeExpenseLine[]) {
  return [...lines].sort((a, b) =>
    `${a.orgaoCodigo}|${a.unidadeCodigo}|${a.fonteRecurso}`.localeCompare(
      `${b.orgaoCodigo}|${b.unidadeCodigo}|${b.fonteRecurso}`,
    ),
  );
}

export function atendeExpensesUrl(portal: string, ano: number, ate: string) {
  return `${portal}${ATENDE_DESPESAS_PATH}?dataInicial=01/01/${ano}&dataFinal=${ate}`;
}

/** Cursor: último exercício coletado. A cada execução relê o exercício anterior e o atual. */
function yearsToCollect(ctx: CollectorContext, currentYear: number) {
  const startYear = Number(ctx.config?.startYear ?? currentYear - 1);
  const fromCursor = Number(ctx.cursor);
  const first =
    Number.isInteger(fromCursor) && fromCursor > 2000
      ? Math.max(fromCursor - 1, startYear)
      : startYear;
  const years: number[] = [];
  for (let y = Math.max(2000, first); y <= currentYear; y++) years.push(y);
  return years;
}

export const atendeDespesasCollector: Collector<AtendeCreditorDocument> = {
  key: "atende.despesas",
  sourceSlug: "prefeitura-gravatai-atende",
  agent: "financeiro",
  description:
    "Despesas da Prefeitura por credor (empenhado, liquidado e pago no ano) na API oficial de dados abertos do Atende.Net.",
  minRequestIntervalMs: ATENDE_CRAWL_DELAY_MS,
  // Um exercício inteiro numa resposta só: o servidor pode demorar.
  requestTimeoutMs: 180_000,
  async run(ctx) {
    const portal = portalOf(ctx);
    await checkAtendeRobots(ctx, portal, ATENDE_DESPESAS_PATH);
    const now = (ctx.now ?? (() => new Date()))();
    const currentYear = Number(atendeDate(now).slice(6));
    const years = yearsToCollect(ctx, currentYear);
    const records: CollectedRecord<AtendeCreditorDocument>[] = [];
    const warnings: string[] = [];
    let lastOk: number | null = null;
    for (const ano of ctx.dryRun ? years.slice(-1) : years) {
      const ate = ano === currentYear ? atendeDate(now) : `31/12/${ano}`;
      const url = atendeExpensesUrl(portal, ano, ate);
      let body: unknown;
      try {
        const res = await ctx.fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`API de despesas respondeu HTTP ${res.status} em ${ano}.`);
        const text = await res.text();
        try {
          body = JSON.parse(text);
        } catch {
          throw new AtendeFormatError(
            `API de despesas não devolveu JSON em ${ano} (início: ${text.slice(0, 80).replace(/\s+/g, " ")}).`,
          );
        }
      } catch (e) {
        if (e instanceof AtendeFormatError) throw e;
        warnings.push((e as Error).message);
        break;
      }
      const { docs, ignored } = parseAtendeExpenses(body, ano, ate);
      if (ignored > 0)
        warnings.push(`${ano}: ${ignored} linha(s) sem CPF/CNPJ válido foram ignoradas.`);
      for (const d of docs) {
        records.push({
          externalId: `despesas:${ano}:${d.cnpj ?? "pf"}`,
          url,
          title: `${d.nome}: despesas de ${ano} (Atende.Net)`,
          data: d,
        });
      }
      lastOk = ano;
    }
    if (lastOk === null) throw new Error(`Nenhum exercício coletado. ${warnings.join(" ")}`);
    return { records, warnings, nextCursor: String(lastOk) };
  },
};

// ---------------------------------------------------------------------------------------------
// Quadro de pessoal (só totais)
// ---------------------------------------------------------------------------------------------

export interface AtendeSalaryStats {
  n: number;
  min: number;
  mediana: number;
  max: number;
}

export interface AtendeStaffPosition {
  cargo: string;
  total: number;
  afastados: number;
  regimes: Record<string, number>;
  classificacoes: Record<string, number>;
  salarioBase: AtendeSalaryStats | null;
}

export interface AtendeStaffSnapshot {
  /** Data da leitura (DD/MM/AAAA). */
  dataReferencia: string;
  /** Total informado pela API (tipoBusca=1: trabalhando e afastados). */
  totalRegistros: number;
  /** Registros efetivamente somados. */
  lidos: number;
  /** true quando é só amostra (simulação). */
  amostra: boolean;
  entidades: Record<string, number>;
  regimes: Record<string, number>;
  classificacoes: Record<string, number>;
  formasInvestidura: Record<string, number>;
  lotacoes: { lotacao: string; total: number }[];
  cargos: AtendeStaffPosition[];
}

interface RawStaff {
  entidade?: unknown;
  situacao?: unknown;
  regime?: unknown;
  classificacao?: unknown;
  formaInvestidura?: unknown;
  centroCusto?: unknown;
  cargo?: unknown;
  salarioBase?: unknown;
}

export function parseAtendeStaffPage(body: unknown) {
  const b = body as {
    registros?: unknown;
    paginaAtual?: unknown;
    totalPaginas?: unknown;
    totalRegistros?: unknown;
  } | null;
  if (!b || typeof b !== "object" || !Array.isArray(b.registros)) {
    throw new AtendeFormatError("Resposta de pessoal sem a lista registros.");
  }
  const totalPaginas = Number(b.totalPaginas);
  const totalRegistros = Number(b.totalRegistros);
  if (!Number.isInteger(totalPaginas) || totalPaginas < 0 || !Number.isInteger(totalRegistros)) {
    throw new AtendeFormatError("Resposta de pessoal sem totalPaginas/totalRegistros.");
  }
  return { registros: b.registros as RawStaff[], totalPaginas, totalRegistros };
}

const inc = (o: Record<string, number>, k: string) => {
  const key = k || "Não informado";
  o[key] = (o[key] ?? 0) + 1;
};

function stats(values: number[]): AtendeSalaryStats | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const mediana = s.length % 2 ? s[mid]! : Math.round(((s[mid - 1]! + s[mid]!) / 2) * 100) / 100;
  return { n: s.length, min: s[0]!, mediana, max: s[s.length - 1]! };
}

/** Soma os registros em totais. Nada que identifique a pessoa é guardado. */
export class AtendeStaffAggregator {
  private lidos = 0;
  private readonly entidades: Record<string, number> = {};
  private readonly regimes: Record<string, number> = {};
  private readonly classificacoes: Record<string, number> = {};
  private readonly formas: Record<string, number> = {};
  private readonly lotacoes: Record<string, number> = {};
  private readonly cargos = new Map<
    string,
    {
      total: number;
      afastados: number;
      regimes: Record<string, number>;
      classificacoes: Record<string, number>;
      salarios: number[];
    }
  >();

  add(r: RawStaff) {
    this.lidos++;
    const regime = str(r.regime);
    const classificacao = str(r.classificacao);
    inc(this.entidades, str(r.entidade));
    inc(this.regimes, regime);
    inc(this.classificacoes, classificacao);
    inc(this.formas, str(r.formaInvestidura));
    inc(this.lotacoes, str(r.centroCusto));
    const cargo = str(r.cargo) || "Não informado";
    const c = this.cargos.get(cargo) ?? {
      total: 0,
      afastados: 0,
      regimes: {},
      classificacoes: {},
      salarios: [],
    };
    c.total++;
    if (/afast/i.test(str(r.situacao))) c.afastados++;
    inc(c.regimes, regime);
    inc(c.classificacoes, classificacao);
    const sal = parseAtendeMoney(r.salarioBase);
    if (sal !== null && sal > 0) c.salarios.push(sal);
    this.cargos.set(cargo, c);
  }

  snapshot(dataReferencia: string, totalRegistros: number, amostra: boolean): AtendeStaffSnapshot {
    return {
      dataReferencia,
      totalRegistros,
      lidos: this.lidos,
      amostra,
      entidades: this.entidades,
      regimes: this.regimes,
      classificacoes: this.classificacoes,
      formasInvestidura: this.formas,
      lotacoes: Object.entries(this.lotacoes)
        .map(([lotacao, total]) => ({ lotacao, total }))
        .sort((a, b) => b.total - a.total || a.lotacao.localeCompare(b.lotacao)),
      cargos: [...this.cargos.entries()]
        .map(([cargo, c]) => ({
          cargo,
          total: c.total,
          afastados: c.afastados,
          regimes: c.regimes,
          classificacoes: c.classificacoes,
          salarioBase: stats(c.salarios),
        }))
        .sort((a, b) => b.total - a.total || a.cargo.localeCompare(b.cargo)),
    };
  }
}

export function atendeStaffUrl(portal: string, pagina: number) {
  return `${portal}${ATENDE_PESSOAL_PATH}?tipoBusca=1&pagina=${pagina}`;
}

export const ATENDE_STAFF_EXTERNAL_ID = "pessoal:quadro";

export const atendePessoalCollector: Collector<AtendeStaffSnapshot> = {
  key: "atende.pessoal",
  sourceSlug: "prefeitura-gravatai-atende",
  agent: "financeiro",
  description:
    "Quadro de pessoal da Prefeitura (quantidade por cargo, lotação e regime, salário base por cargo) na API oficial de dados abertos do Atende.Net, sem nomes.",
  minRequestIntervalMs: ATENDE_CRAWL_DELAY_MS,
  requestTimeoutMs: 60_000,
  async run(ctx) {
    const portal = portalOf(ctx);
    await checkAtendeRobots(ctx, portal, ATENDE_PESSOAL_PATH);
    const maxPages = Math.max(1, Number(ctx.config?.maxPages ?? 3000));
    const limit = ctx.dryRun ? 2 : maxPages;
    const agg = new AtendeStaffAggregator();
    let totalPaginas = 1;
    let totalRegistros = 0;
    let pagina = 1;
    for (; pagina <= Math.min(totalPaginas, limit); pagina++) {
      const url = atendeStaffUrl(portal, pagina);
      const res = await ctx.fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok)
        throw new Error(`API de pessoal respondeu HTTP ${res.status} na página ${pagina}.`);
      const text = await res.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new AtendeFormatError(
          `API de pessoal não devolveu JSON na página ${pagina} (início: ${text.slice(0, 80).replace(/\s+/g, " ")}).`,
        );
      }
      const page = parseAtendeStaffPage(body);
      if (pagina === 1) {
        totalPaginas = page.totalPaginas;
        totalRegistros = page.totalRegistros;
      }
      for (const r of page.registros) agg.add(r);
      if (page.registros.length === 0) break;
    }
    const amostra = pagina <= totalPaginas;
    if (amostra && !ctx.dryRun) {
      // Total parcial enganaria: sem gravar.
      throw new Error(
        `Quadro de pessoal tem ${totalPaginas} páginas, acima do limite maxPages=${maxPages}; nada gravado.`,
      );
    }
    const snap = agg.snapshot(
      atendeDate((ctx.now ?? (() => new Date()))()),
      totalRegistros,
      amostra,
    );
    const warnings: string[] = [];
    if (!amostra && snap.lidos !== totalRegistros) {
      warnings.push(`A API informou ${totalRegistros} registros e foram lidos ${snap.lidos}.`);
    }
    return {
      records: [
        {
          externalId: ATENDE_STAFF_EXTERNAL_ID,
          url: `${portal}/transparencia/item/api-de-dados-abertos-de-pessoal`,
          title: `Quadro de pessoal da Prefeitura em ${snap.dataReferencia} (Atende.Net)`,
          publishedAt: new Date(),
          data: snap,
        },
      ],
      warnings,
    };
  },
};
