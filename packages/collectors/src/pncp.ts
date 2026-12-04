/**
 * Coletores do PNCP (Portal Nacional de Contratações Públicas), API de consultas.
 *
 * Referência: "Manual das APIs de Consultas PNCP", versão 1.0
 * (https://www.gov.br/pncp/pt-br/pncp/manuais/ManualPNCPAPIConsultasVerso1.0.pdf).
 *  - URL base (seção 3.1): https://pncp.gov.br/api/consulta
 *  - Envelope padronizado (seção 4.2): data, totalRegistros, totalPaginas, numeroPagina, paginasRestantes, empty
 *  - Modalidades (seção 5.2): códigos 1 a 13
 *  - Contratações por data de publicação (seção 6.3): GET /v1/contratacoes/publicacao
 *  - Contratos por data de publicação (seção 6.6): GET /v1/contratos
 *  - Sem conteúdo: HTTP 204
 * O manual não informa limite de requisições nem intervalo máximo de datas: usamos janelas curtas
 * e intervalo mínimo entre chamadas, ajustáveis na configuração da tarefa.
 */
import { CircuitOpenError } from "./http";
import type { CollectedRecord, Collector, CollectorContext, CollectorResult } from "./types";

export const PNCP_BASE_URL = "https://pncp.gov.br/api/consulta";

/** Seção 5.2 do manual. */
export const PNCP_MODALIDADES: Record<number, string> = {
  1: "Leilão - Eletrônico",
  2: "Diálogo Competitivo",
  3: "Concurso",
  4: "Concorrência - Eletrônica",
  5: "Concorrência - Presencial",
  6: "Pregão - Eletrônico",
  7: "Pregão - Presencial",
  8: "Dispensa de Licitação",
  9: "Inexigibilidade",
  10: "Manifestação de Interesse",
  11: "Pré-qualificação",
  12: "Credenciamento",
  13: "Leilão - Presencial",
};

export type ProcurementModalityKey =
  | "PREGAO"
  | "CONCORRENCIA"
  | "CONCURSO"
  | "LEILAO"
  | "DIALOGO_COMPETITIVO"
  | "DISPENSA"
  | "INEXIGIBILIDADE"
  | "CREDENCIAMENTO"
  | "OTHER";

export function modalityFromPncp(id: number | null | undefined): ProcurementModalityKey {
  switch (id) {
    case 1:
    case 13:
      return "LEILAO";
    case 2:
      return "DIALOGO_COMPETITIVO";
    case 3:
      return "CONCURSO";
    case 4:
    case 5:
      return "CONCORRENCIA";
    case 6:
    case 7:
      return "PREGAO";
    case 8:
      return "DISPENSA";
    case 9:
      return "INEXIGIBILIDADE";
    case 12:
      return "CREDENCIAMENTO";
    default:
      return "OTHER";
  }
}

interface PncpOrgao {
  cnpj?: string | null;
  razaosocial?: string | null; // grafia da seção 6.3
  razaoSocial?: string | null; // grafia da seção 6.6
  poderId?: string | null;
  esferaId?: string | null;
}
interface PncpUnidade {
  codigoUnidade?: string | null;
  nomeUnidade?: string | null;
  codigoIbge?: number | string | null;
  municipioNome?: string | null;
  ufSigla?: string | null;
  ufNome?: string | null;
}

/** Campos da seção 6.3 (contratações). */
export interface PncpContratacao {
  numeroControlePNCP: string;
  numeroCompra?: string | null;
  anoCompra?: number | null;
  processo?: string | null;
  modalidadeId?: number | null;
  modalidadeNome?: string | null;
  modoDisputaNome?: string | null;
  situacaoCompraId?: number | null;
  situacaoCompraNome?: string | null;
  objetoCompra?: string | null;
  informacaoComplementar?: string | null;
  srp?: boolean | null;
  amparoLegal?: { codigo?: number; nome?: string; descricao?: string } | null;
  valorTotalEstimado?: number | null;
  valorTotalHomologado?: number | null;
  dataAberturaProposta?: string | null;
  dataEncerramentoProposta?: string | null;
  dataPublicacaoPncp?: string | null;
  dataInclusao?: string | null;
  dataAtualizacao?: string | null;
  sequencialCompra?: number | null;
  orgaoEntidade?: PncpOrgao | null;
  unidadeOrgao?: PncpUnidade | null;
  linkSistemaOrigem?: string | null;
  [k: string]: unknown;
}

/** Campos da seção 6.6 (contratos e empenhos com força de contrato). */
export interface PncpContrato {
  numeroControlePNCP: string;
  numeroControlePNCPCompra?: string | null;
  numeroContratoEmpenho?: string | null;
  anoContrato?: number | null;
  sequencialContrato?: number | null;
  processo?: string | null;
  tipoContrato?: { Id?: number; Nome?: string; id?: number; nome?: string } | null;
  categoriaProcesso?: { Id?: number; Nome?: string; id?: number; nome?: string } | null;
  receita?: boolean | null;
  objetoContrato?: string | null;
  informacaoComplementar?: string | null;
  orgaoEntidade?: PncpOrgao | null;
  unidadeOrgao?: PncpUnidade | null;
  tipoPessoa?: string | null;
  niFornecedor?: string | null;
  nomeRazaoSocialFornecedor?: string | null;
  tipoPessoaSubContratada?: string | null;
  niFornecedorSubContratado?: string | null;
  nomeFornecedorSubContratado?: string | null;
  valorInicial?: number | null;
  numeroParcelas?: number | null;
  valorParcela?: number | null;
  valorGlobal?: number | null;
  valorAcumulado?: number | null;
  dataAssinatura?: string | null;
  dataVigenciaInicio?: string | null;
  dataVigenciaFim?: string | null;
  numeroRetificacao?: number | null;
  dataPublicacaoPncp?: string | null;
  dataAtualizacao?: string | null;
  [k: string]: unknown;
}

interface PncpEnvelope<T> {
  data?: T[] | null;
  totalRegistros?: number;
  totalPaginas?: number;
  numeroPagina?: number;
  paginasRestantes?: number;
  empty?: boolean;
}

export class PncpHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    body: string,
  ) {
    super(`PNCP respondeu HTTP ${status} em ${url}: ${body.slice(0, 300)}`);
  }
}

/** AAAAMMDD, como exige o manual. */
export function pncpDate(d: Date): string {
  return d.toISOString().slice(0, 10).replaceAll("-", "");
}

/** Converte "AAAA-MM-DD" ou "AAAAMMDD" em Date (UTC, meia-noite). */
export function parseDay(s: string): Date {
  const digits = s.replaceAll("-", "");
  if (!/^\d{8}$/.test(digits)) throw new Error(`Data inválida: "${s}" (use AAAA-MM-DD).`);
  return new Date(Date.UTC(+digits.slice(0, 4), +digits.slice(4, 6) - 1, +digits.slice(6, 8)));
}

const DAY = 86_400_000;

/** Janela padrão por consulta (ajustável em `windowDays` na configuração da tarefa). */
export const PNCP_WINDOW_DAYS = 30;
/** Duração máxima padrão de uma execução; o que faltar continua na próxima. */
export const PNCP_MAX_RUN_MINUTES = 60;

/** Divide [start, end] em janelas de até `days` dias (inclusivas). */
export function dateWindows(start: Date, end: Date, days: number): [Date, Date][] {
  const out: [Date, Date][] = [];
  let a = start.getTime();
  const b = end.getTime();
  while (a <= b) {
    const z = Math.min(a + (days - 1) * DAY, b);
    out.push([new Date(a), new Date(z)]);
    a = z + DAY;
  }
  return out;
}

/**
 * Limites de `tamanhoPagina` por endpoint, conforme a especificação OpenAPI oficial
 * (https://pncp.gov.br/api/consulta/v3/api-docs): mínimo 10 em ambos; máximo 50 em
 * /v1/contratacoes/publicacao e 500 em /v1/contratos. Fora disso a API responde HTTP 400.
 */
export const PNCP_PAGE_LIMITS = {
  "/v1/contratacoes/publicacao": { min: 10, max: 50 },
  "/v1/contratos": { min: 10, max: 500 },
} as const;

export type PncpPath = keyof typeof PNCP_PAGE_LIMITS;

/** Ajusta o tamanho de página ao intervalo aceito pelo endpoint (padrão: o máximo). */
export function pncpPageSize(path: PncpPath, wanted?: number): number {
  const { min, max } = PNCP_PAGE_LIMITS[path];
  const n = Math.trunc(Number(wanted));
  if (!Number.isFinite(n) || n <= 0) return max;
  return Math.min(max, Math.max(min, n));
}

/**
 * A API de Consultas do PNCP é lenta (dezenas de segundos por consulta em produção) e às
 * vezes fecha a conexão. Por isso: tempo limite generoso por página e retentativa com
 * espera crescente em falha transitória (rede, tempo limite, 429 e 5xx).
 */
export const PNCP_REQUEST_TIMEOUT_MS = 90_000;
export const PNCP_RETRY_DELAYS_MS = [5_000, 20_000, 60_000] as const;

function isTransientStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Uma página, com retentativa. Erros definitivos (4xx, circuito aberto) sobem na hora. */
async function fetchPncpPage<T>(
  ctx: Pick<CollectorContext, "fetch" | "sleep">,
  url: string,
): Promise<PncpEnvelope<T> | null> {
  const sleep = ctx.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    const delay = PNCP_RETRY_DELAYS_MS[attempt];
    try {
      const res = await ctx.fetch(url, { headers: { Accept: "application/json" } });
      if (res.status === 204) return null;
      if (!res.ok) {
        const err = new PncpHttpError(res.status, url, await res.text().catch(() => ""));
        if (!isTransientStatus(res.status) || delay === undefined) throw err;
      } else {
        // A leitura do corpo também pode falhar (conexão fechada no meio da resposta).
        return (await res.json()) as PncpEnvelope<T>;
      }
    } catch (e) {
      if (e instanceof PncpHttpError || e instanceof CircuitOpenError || delay === undefined) {
        throw e;
      }
    }
    await sleep(delay);
  }
}

/** Busca todas as páginas de um endpoint do PNCP. HTTP 204 = sem registros. */
export async function fetchPncpAll<T>(
  ctx: Pick<CollectorContext, "fetch" | "sleep">,
  path: PncpPath,
  params: Record<string, string | number>,
  opts: { pageSize?: number; maxPages?: number } = {},
): Promise<{ items: T[]; urls: string[] }> {
  const items: T[] = [];
  const urls: string[] = [];
  const maxPages = opts.maxPages ?? 200;
  for (let pagina = 1; pagina <= maxPages; pagina++) {
    const qs = new URLSearchParams(
      Object.entries({ ...params, pagina, tamanhoPagina: pncpPageSize(path, opts.pageSize) }).map(
        ([k, v]): [string, string] => [k, String(v)],
      ),
    );
    const url = `${PNCP_BASE_URL}${path}?${qs}`;
    urls.push(url);
    const body = await fetchPncpPage<T>(ctx, url);
    if (!body) break;
    const data = body.data ?? [];
    items.push(...data);
    const remaining =
      body.paginasRestantes ??
      (body.totalPaginas !== undefined ? body.totalPaginas - pagina : data.length > 0 ? 1 : 0);
    if (body.empty || data.length === 0 || remaining <= 0) break;
    if (pagina === maxPages) {
      throw new Error(`PNCP: limite de ${maxPages} páginas atingido em ${path}; reduza a janela.`);
    }
  }
  return { items, urls };
}

/** Janelas seguidas sem resposta que fazem a execução parar: a fonte está fora do ar. */
export const PNCP_MAX_CONSECUTIVE_FAILED_WINDOWS = 3;

/**
 * Percorre as janelas de datas em ordem. Uma janela que continua falhando depois das
 * retentativas é pulada e registrada, e a coleta segue com as seguintes. A execução para
 * de forma limpa quando:
 *  - `PNCP_MAX_CONSECUTIVE_FAILED_WINDOWS` janelas seguidas falham ou o circuito abre
 *    (fonte fora do ar); ou
 *  - passa da duração máxima (`maxRunMinutes`).
 * Em qualquer desses casos devolve o que foi coletado com um aviso, e o cursor fica na
 * primeira janela não concluída: a próxima execução retoma dali (regravar o que já veio
 * não duplica). Se nenhuma janela respondeu, continua sendo erro.
 */
export async function collectPncpWindows<T>(
  cfg: PncpConfig,
  range: { start: Date; end: Date },
  collectWindow: (a: Date, b: Date) => Promise<CollectedRecord<T>[]>,
  clock: () => number = Date.now,
): Promise<CollectorResult<T>> {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const seen = new Map<string, CollectedRecord<T>>();
  const windows = dateWindows(range.start, range.end, cfg.windowDays ?? PNCP_WINDOW_DAYS);
  const maxMinutes = cfg.maxRunMinutes ?? PNCP_MAX_RUN_MINUTES;
  const deadline = clock() + maxMinutes * 60_000;
  const skipped: [Date, Date][] = [];
  let completed = 0;
  let consecutive = 0;
  let pending: Date | null = null; // início da primeira janela não concluída
  let stop: string | null = null;
  let lastError: unknown;
  for (const [a, b] of windows) {
    if (completed + skipped.length > 0 && clock() >= deadline) {
      pending ??= a;
      stop = `duração máxima de ${maxMinutes} min atingida.`;
      break;
    }
    try {
      const records = await collectWindow(a, b);
      for (const r of records) seen.set(r.externalId, r);
      completed++;
      consecutive = 0;
    } catch (e) {
      lastError = e;
      pending ??= a;
      if (e instanceof CircuitOpenError) {
        stop = "fonte fora do ar (circuito aberto).";
        break;
      }
      if (e instanceof PncpHttpError && !isTransientStatus(e.status)) {
        stop = "a fonte recusou a consulta (erro que não se resolve repetindo).";
        break;
      }
      skipped.push([a, b]);
      if (++consecutive >= PNCP_MAX_CONSECUTIVE_FAILED_WINDOWS) {
        stop = `${consecutive} janelas seguidas sem resposta.`;
        break;
      }
    }
  }
  if (!pending) return { records: [...seen.values()], nextCursor: day(range.end) };
  if (completed === 0) throw lastError ?? new Error("PNCP: nenhuma janela concluída.");
  // O próximo início é "cursor - sobreposição": compensa para retomar da janela pendente.
  const resume = Math.min(
    pending.getTime() - DAY + (cfg.overlapDays ?? 0) * DAY,
    range.end.getTime(),
  );
  const parts: string[] = [];
  if (skipped.length) {
    const list = skipped.map(([a, b]) => `${day(a)} a ${day(b)}`).join("; ");
    parts.push(`${skipped.length} janela(s) sem resposta pulada(s): ${list}.`);
  }
  if (stop) parts.push(`Execução interrompida: ${stop}`);
  if (lastError) {
    const reason = lastError instanceof Error ? lastError.message : String(lastError);
    parts.push(`Último erro: ${reason.slice(0, 300)}`);
  }
  return {
    records: [...seen.values()],
    nextCursor: day(new Date(resume)),
    warnings: [
      `Coleta parcial do PNCP: ${parts.join(" ")} A próxima execução retoma em ${day(pending)}.`,
    ],
  };
}

/** Últimos dias coletados primeiro quando o histórico está atrasado. */
export const PNCP_RECENT_DAYS = 45;

/**
 * Como `collectPncpWindows`, mas quando o início está mais de 2 × `recentDays` atrás do fim
 * (histórico atrasado), coleta antes os últimos `recentDays` dias e depois segue o histórico
 * com o tempo que sobrar. O cursor continua marcando só o avanço do histórico: os dias
 * recentes voltam a ser consultados a cada execução até o histórico alcançá-los.
 */
export async function collectPncpPrioritized<T>(
  cfg: PncpConfig,
  range: { start: Date; end: Date },
  collectWindow: (a: Date, b: Date) => Promise<CollectedRecord<T>[]>,
  clock: () => number = Date.now,
): Promise<CollectorResult<T>> {
  const recent = cfg.recentDays ?? PNCP_RECENT_DAYS;
  const recentStart = new Date(range.end.getTime() - (recent - 1) * DAY);
  if (recent <= 0 || range.start.getTime() >= range.end.getTime() - 2 * recent * DAY) {
    return collectPncpWindows(cfg, range, collectWindow, clock);
  }
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const began = clock();
  const maxMinutes = cfg.maxRunMinutes ?? PNCP_MAX_RUN_MINUTES;
  const warnings: string[] = [];
  const seen = new Map<string, CollectedRecord<T>>();
  let recentOk = false;
  try {
    const r = await collectPncpWindows(
      cfg,
      { start: recentStart, end: range.end },
      collectWindow,
      clock,
    );
    for (const x of r.records) seen.set(x.externalId, x);
    recentOk = true;
    if (r.warnings?.length) warnings.push(...r.warnings.map((w) => `Dias recentes: ${w}`));
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    warnings.push(
      `Dias recentes (${day(recentStart)} a ${day(range.end)}) sem resposta: ${reason.slice(0, 300)}`,
    );
  }
  const left = maxMinutes - (clock() - began) / 60_000;
  // Cursor que faz a próxima execução recomeçar no mesmo início (compensa a sobreposição).
  const keep = day(new Date(range.start.getTime() + (cfg.overlapDays ?? 0) * DAY));
  if (left <= 0) {
    return {
      records: [...seen.values()],
      nextCursor: keep,
      warnings: [
        ...warnings,
        `Histórico do PNCP não avançou nesta execução (tempo gasto nos dias recentes); retoma em ${day(range.start)}.`,
      ],
    };
  }
  const backEnd = new Date(recentStart.getTime() - DAY);
  let back: CollectorResult<T>;
  try {
    back = await collectPncpWindows(
      { ...cfg, maxRunMinutes: left },
      { start: range.start, end: backEnd },
      collectWindow,
      clock,
    );
  } catch (e) {
    if (!recentOk) throw e;
    const reason = e instanceof Error ? e.message : String(e);
    return {
      records: [...seen.values()],
      nextCursor: keep,
      warnings: [...warnings, `Histórico do PNCP sem resposta: ${reason.slice(0, 300)}`],
    };
  }
  for (const x of back.records) seen.set(x.externalId, x);
  return {
    records: [...seen.values()],
    nextCursor: back.nextCursor,
    warnings: [...warnings, ...(back.warnings ?? [])],
  };
}

/**
 * CPF de pessoa física nunca é guardado completo: mantém só os 6 dígitos centrais,
 * no padrão "***.456.789-**". CNPJ (14 dígitos) é dado público de pessoa jurídica.
 */
export function maskCpf(ni: string | null | undefined): string | null {
  if (!ni) return null;
  const d = ni.replace(/\D/g, "");
  if (d.length !== 11) return ni;
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function sanitizeContrato(c: PncpContrato): PncpContrato {
  return {
    ...c,
    niFornecedor: maskCpf(c.niFornecedor),
    niFornecedorSubContratado: maskCpf(c.niFornecedorSubContratado),
  };
}

export interface PncpConfig {
  /** Código IBGE do município (7 dígitos). */
  ibgeCode: string;
  /** Início da carga inicial (AAAA-MM-DD), usado quando não há cursor. */
  startDate?: string;
  /** Tamanho da janela de datas por consulta. Padrão 30 dias. */
  windowDays?: number;
  /** Dias reconsultados antes do cursor para captar retificações. Padrão 15. */
  overlapDays?: number;
  /** Modalidades consultadas (o manual exige uma por consulta). Padrão: 1 a 13. */
  modalidades?: number[];
  /** Contratos: CNPJs dos órgãos do município (descobertos a partir das contratações). */
  cnpjs?: string[];
  /**
   * Contratos: CNPJs fixos conferidos em fonte oficial, somados aos descobertos.
   * Garante a coleta mesmo antes de existir alguma contratação gravada.
   */
  cnpjsBase?: string[];
  /** Duração máxima de uma execução, em minutos. Padrão 60; o resto fica para a próxima. */
  maxRunMinutes?: number;
  /** Tamanho de página desejado; é ajustado ao limite de cada endpoint. */
  pageSize?: number;
  /**
   * Com atraso grande (carga inicial ou fila acumulada), coleta primeiro os últimos N dias e
   * só depois continua o histórico pelo cursor, para o site não ficar meses sem as
   * contratações atuais. Padrão 45; 0 desliga.
   */
  recentDays?: number;
}

function readCnpjs(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.map((c) => String(c).replace(/\D/g, "")).filter((c) => c.length === 14);
}

export function readPncpConfig(raw: Record<string, unknown> | undefined): PncpConfig {
  const ibgeCode = String(raw?.ibgeCode ?? "");
  if (!/^\d{7}$/.test(ibgeCode)) throw new Error("Configuração sem ibgeCode de 7 dígitos.");
  return {
    ibgeCode,
    startDate: typeof raw?.startDate === "string" ? raw.startDate : undefined,
    windowDays: Number(raw?.windowDays ?? PNCP_WINDOW_DAYS) || PNCP_WINDOW_DAYS,
    overlapDays: Number(raw?.overlapDays ?? 15) || 0,
    modalidades: Array.isArray(raw?.modalidades)
      ? (raw.modalidades as unknown[]).map(Number).filter((n) => PNCP_MODALIDADES[n])
      : undefined,
    maxRunMinutes: Number(raw?.maxRunMinutes ?? PNCP_MAX_RUN_MINUTES) || PNCP_MAX_RUN_MINUTES,
    cnpjs: readCnpjs(raw?.cnpjs),
    cnpjsBase: readCnpjs(raw?.cnpjsBase),
    pageSize: raw?.pageSize === undefined ? undefined : Number(raw.pageSize) || undefined,
    recentDays:
      raw?.recentDays === undefined
        ? PNCP_RECENT_DAYS
        : Math.max(0, Math.trunc(Number(raw.recentDays) || 0)),
  };
}

/** Período a consultar: do cursor (menos a sobreposição) ou da data inicial até hoje. */
export function collectionRange(
  cfg: PncpConfig,
  cursor: string | null | undefined,
  now: Date,
): { start: Date; end: Date } {
  const end = parseDay(now.toISOString().slice(0, 10));
  let start: Date;
  if (cursor) start = new Date(parseDay(cursor).getTime() - (cfg.overlapDays ?? 0) * DAY);
  else if (cfg.startDate) start = parseDay(cfg.startDate);
  else start = new Date(end.getTime() - 90 * DAY);
  if (start > end) start = end;
  return { start, end };
}

function sameIbge(u: PncpUnidade | null | undefined, ibge: string) {
  return u?.codigoIbge !== undefined && u?.codigoIbge !== null && String(u.codigoIbge) === ibge;
}

function httpsOr(url: string | null | undefined, fallback: string) {
  return url && /^https:\/\//i.test(url) ? url : fallback;
}

export function contratacaoRecord(
  c: PncpContratacao,
  apiUrl: string,
): CollectedRecord<PncpContratacao> {
  const titleBits = [
    c.modalidadeNome ?? PNCP_MODALIDADES[c.modalidadeId ?? 0],
    c.numeroCompra && c.anoCompra ? `${c.numeroCompra}/${c.anoCompra}` : null,
  ].filter(Boolean);
  return {
    externalId: `contratacao:${c.numeroControlePNCP}`,
    url: httpsOr(c.linkSistemaOrigem, apiUrl),
    publishedAt: c.dataPublicacaoPncp ? new Date(c.dataPublicacaoPncp) : undefined,
    title: `${titleBits.join(" ")} — ${(c.objetoCompra ?? "").slice(0, 160)}`.trim(),
    data: c,
  };
}

export function contratoRecord(c: PncpContrato, apiUrl: string): CollectedRecord<PncpContrato> {
  return {
    externalId: `contrato:${c.numeroControlePNCP}`,
    url: apiUrl,
    publishedAt: c.dataPublicacaoPncp ? new Date(c.dataPublicacaoPncp) : undefined,
    title: `Contrato ${c.numeroContratoEmpenho ?? c.numeroControlePNCP} — ${(
      c.objetoContrato ?? ""
    ).slice(0, 160)}`,
    data: sanitizeContrato(c),
  };
}

export const pncpContratacoesCollector: Collector<PncpContratacao> = {
  key: "pncp.contratacoes",
  sourceSlug: "pncp",
  agent: "licitacoes",
  description:
    "Contratações (licitações, dispensas e inexigibilidades) do município publicadas no PNCP, por modalidade e janela de datas.",
  minRequestIntervalMs: 1_000,
  requestTimeoutMs: PNCP_REQUEST_TIMEOUT_MS,
  async run(ctx) {
    const cfg = readPncpConfig(ctx.config);
    const now = ctx.now?.() ?? new Date();
    const { start, end } = collectionRange(cfg, ctx.cursor, now);
    const modalidades = cfg.modalidades ?? Object.keys(PNCP_MODALIDADES).map(Number);
    return collectPncpPrioritized(cfg, { start, end }, async (a, b) => {
      const out: CollectedRecord<PncpContratacao>[] = [];
      for (const mod of modalidades) {
        const { items, urls } = await fetchPncpAll<PncpContratacao>(
          ctx,
          "/v1/contratacoes/publicacao",
          {
            dataInicial: pncpDate(a),
            dataFinal: pncpDate(b),
            codigoModalidadeContratacao: mod,
            codigoMunicipioIbge: cfg.ibgeCode,
          },
          { pageSize: cfg.pageSize },
        );
        for (const c of items) {
          // Verificação: o filtro é do lado da API; conferimos de novo antes de aceitar.
          if (!c?.numeroControlePNCP || !sameIbge(c.unidadeOrgao, cfg.ibgeCode)) continue;
          out.push(contratacaoRecord(c, urls[0]!));
        }
      }
      return out;
    });
  },
};

export const pncpContratosCollector: Collector<PncpContrato> = {
  key: "pncp.contratos",
  sourceSlug: "pncp",
  agent: "licitacoes",
  description:
    "Contratos e empenhos com força de contrato dos órgãos do município (CNPJs descobertos nas contratações), publicados no PNCP.",
  minRequestIntervalMs: 1_000,
  requestTimeoutMs: PNCP_REQUEST_TIMEOUT_MS,
  async run(ctx) {
    const cfg = readPncpConfig(ctx.config);
    const cnpjs = [...new Set([...(cfg.cnpjsBase ?? []), ...(cfg.cnpjs ?? [])])];
    if (!cnpjs.length) {
      throw new Error(
        "Nenhum CNPJ de órgão do município conhecido. Informe cnpjsBase na configuração da tarefa ou rode antes a coleta de contratações (pncp.contratacoes).",
      );
    }
    const now = ctx.now?.() ?? new Date();
    const { start, end } = collectionRange(cfg, ctx.cursor, now);
    return collectPncpPrioritized(cfg, { start, end }, async (a, b) => {
      const out: CollectedRecord<PncpContrato>[] = [];
      for (const cnpj of cnpjs) {
        const { items, urls } = await fetchPncpAll<PncpContrato>(
          ctx,
          "/v1/contratos",
          { dataInicial: pncpDate(a), dataFinal: pncpDate(b), cnpjOrgao: cnpj },
          { pageSize: cfg.pageSize },
        );
        for (const c of items) {
          if (!c?.numeroControlePNCP || !sameIbge(c.unidadeOrgao, cfg.ibgeCode)) continue;
          out.push(contratoRecord(c, urls[0]!));
        }
      }
      return out;
    });
  },
};
