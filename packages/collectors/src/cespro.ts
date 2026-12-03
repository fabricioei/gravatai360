/**
 * Coletor do Portal de Legislação do Município (CESPRO), o portal oficial de leis e decretos de
 * Gravataí ligado no site da Prefeitura (menu "LEGISLAÇÃO" de gravatai.atende.net/cidadao aponta para
 * https://gravatai.cespro.com.br/).
 *
 * Conferido em 03/12/2026, no navegador:
 *  - robots.txt de gravatai.cespro.com.br vem vazio e o de cespro.com.br só proíbe /cgi-bin/ e /wusage;
 *    não há CAPTCHA nem verificação anti-robô na pesquisa (o reCAPTCHA da página é só do formulário
 *    "Seguir município").
 *  - A página de pesquisa (pesquisaLegislacao.php) é montada por JavaScript a partir de
 *    POST https://cespro.com.br/_data/api.php?<mesmos parâmetros da página>&operacao=content-pesquisa
 *    com corpo JSON {"ID": <cdMunicipio>, "lmdp": 0}. A resposta é JSON e traz
 *    dados_legislacao_resultado_pesquisa_json (objeto "1".."50" com id, ds_title, ds_resumo, ds_status,
 *    ds_status_link, ds_status_link_title, ds_link) e dados_paginacao_resultado_new
 *    ("Encontrado(s) 6573 Diploma(s) Legais em 132 página(s).").
 *  - Pesquisa por tipo (busca=t, cdTipo, dsStatus=Todos, AnoInicio=0, AnoFinal=<ano>), 50 por página,
 *    da mais recente para a mais antiga. Tipos de Gravataí (cdMunicipio=7545): 23490 Leis Municipais
 *    (6.573), 23491 Leis Complementares (16), 23480 Emendas à Lei Orgânica (26), 23500 Decretos
 *    Municipais (27.467).
 *
 * Só guardamos o que a listagem oficial informa (número, data do ato, ementa, situação e o link para o
 * texto integral). O texto das normas fica na fonte. A situação ("EM VIGOR", "REVOGADA"…) é a publicada
 * pelo portal, com o detalhe que ele mostra ("Revogada pela Lei Municipal nº 4.416, de 17.12.2021").
 */
import { isAllowed, parseRobots } from "./robots";
import { USER_AGENT } from "./http";
import type { CollectedRecord, Collector, CollectorContext } from "./types";

export const CESPRO_API_URL = "https://cespro.com.br/_data/api.php";
export const CESPRO_DEFAULT_PORTAL = "https://gravatai.cespro.com.br";
export const CESPRO_DEFAULT_MUNICIPIO = "7545";

export type CesproGroup = "law" | "decree";

export interface CesproType {
  cdTipo: number;
  group: CesproGroup;
  /** Espécie gravada no portal (mesmo vocabulário da importação manual). */
  kind: string;
  /** Prefixo do título na fonte, conferido na listagem. */
  titlePrefix: string;
  /** Páginas lidas na coleta diária (a coleta completa lê todas). */
  dailyPages: number;
}

export const CESPRO_TYPES: CesproType[] = [
  {
    cdTipo: 23490,
    group: "law",
    kind: "Lei Ordinária",
    titlePrefix: "LEI MUNICIPAL",
    dailyPages: 2,
  },
  {
    cdTipo: 23491,
    group: "law",
    kind: "Lei Complementar",
    titlePrefix: "LEI COMPLEMENTAR",
    dailyPages: 1,
  },
  {
    cdTipo: 23480,
    group: "law",
    kind: "Emenda à Lei Orgânica",
    titlePrefix: "EMENDA À LEI ORGÂNICA MUNICIPAL",
    dailyPages: 1,
  },
  {
    cdTipo: 23500,
    group: "decree",
    kind: "Decreto",
    titlePrefix: "DECRETO MUNICIPAL",
    dailyPages: 4,
  },
];

/** Registro gravado em source_documents.rawData e usado pela projeção em leis/decretos. */
export interface CesproNorm {
  id: string;
  cdTipo: number;
  group: CesproGroup;
  kind: string;
  /** Número como publicado ("24.796", "004"). */
  numberText: string;
  /** Número inteiro (leis): 5152, 4. */
  number: number;
  year: number;
  /** Data do ato (AAAA-MM-DD) como consta no título; null quando o título não traz. */
  date: string | null;
  title: string;
  /** Ementa oficial; vazia quando a fonte não informa. */
  summary: string;
  status: string | null;
  statusNote: string | null;
  url: string;
}

interface CesproItem {
  id?: string | number;
  ds_title?: string;
  ds_resumo?: string;
  ds_status?: string;
  ds_status_link?: string | string[];
  ds_status_link_title?: string;
  ds_link?: string;
}

export class CesproFormatError extends Error {}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

/** Texto da fonte sem marcação: a ementa às vezes traz <a>, <u>, <b> e quebras \r\n. */
const clean = (s: unknown) =>
  String(s ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(nbsp|amp|quot|#39|lt|gt);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/**
 * Lê o título oficial: "LEI MUNICIPAL Nº 4.271, DE 17/12/2020", "DECRETO MUNICIPAL Nº 24.790/2026",
 * "LEI COMPLEMENTAR Nº 004, DE 27/06/2022".
 */
export function parseCesproTitle(title: string): {
  numberText: string;
  number: number;
  year: number | null;
  date: string | null;
} | null {
  const t = clean(title).toUpperCase();
  const m = t.match(
    /N[º°O]\.?\s*([\d.]+)(?:\s*\/\s*(\d{4}))?(?:\s*,?\s*DE\s+(\d{2})\/(\d{2})\/(\d{4}))?/,
  );
  if (!m) return null;
  const numberText = m[1]!.replace(/\.$/, "");
  const number = Number.parseInt(numberText.replace(/\./g, ""), 10);
  if (!Number.isFinite(number) || number <= 0) return null;
  let date: string | null = null;
  if (m[3] && m[4] && m[5]) {
    const [dd, mm, yyyy] = [Number(m[3]), Number(m[4]), Number(m[5])];
    const d = new Date(Date.UTC(yyyy, mm - 1, dd));
    if (d.getUTCFullYear() === yyyy && d.getUTCMonth() === mm - 1 && d.getUTCDate() === dd) {
      date = `${m[5]}-${m[4]}-${m[3]}`;
    }
  }
  const year = date ? Number(date.slice(0, 4)) : m[2] ? Number(m[2]) : null;
  return { numberText, number, year, date };
}

/** "Encontrado(s) 6573 Diploma(s) Legais em 132 página(s)." → { total, pages }. */
export function parseCesproPagination(text: unknown): { total: number; pages: number } | null {
  const m = clean(text).match(/Encontrado\(s\)\s*(\d+)\s*Diploma.*?em\s*(\d+)\s*p/i);
  return m ? { total: Number(m[1]), pages: Number(m[2]) } : null;
}

export function cesproSearchQuery(cdMunicipio: string, cdTipo: number, page: number, year: number) {
  return new URLSearchParams({
    busca: "t",
    nPage: String(page),
    cdMunicipio,
    Nro: "",
    Word: "",
    Word3: "",
    Word2: "",
    LocalPesquisa: "Ementa",
    cdTipo: String(cdTipo),
    dsStatus: "Todos",
    AnoInicio: "0",
    AnoFinal: String(year),
    Submit: "Pesquisar",
  }).toString();
}

/** Converte um item da resposta em norma; devolve o motivo quando não dá para usar. */
export function toCesproNorm(
  item: CesproItem,
  type: CesproType,
  portal: string,
  cdMunicipio: string,
): CesproNorm | string {
  const id = String(item.id ?? "").trim();
  const title = clean(item.ds_title);
  if (!/^\d+$/.test(id) || !title) return `item sem id ou título (${title || id || "vazio"})`;
  if (!title.toUpperCase().startsWith(type.titlePrefix)) {
    return `"${title}" não é do tipo ${type.titlePrefix}`;
  }
  const parsed = parseCesproTitle(title);
  if (!parsed || !parsed.year) return `título sem número ou ano: "${title}"`;
  // Algumas normas antigas vêm sem ementa na fonte: entram assim mesmo, e a página avisa.
  const summary = clean(item.ds_resumo);
  const note = clean(item.ds_status_link_title);
  const url = `${portal}/visualizarDiploma.php?cdMunicipio=${encodeURIComponent(cdMunicipio)}&cdDiploma=${id}`;
  return {
    id,
    cdTipo: type.cdTipo,
    group: type.group,
    kind: type.kind,
    numberText: parsed.numberText,
    number: parsed.number,
    year: parsed.year,
    date: parsed.date,
    title,
    summary,
    status: clean(item.ds_status) || null,
    statusNote: note || null,
    url,
  };
}

interface CesproCursor {
  /** Dia (AAAA-MM-DD) da última coleta completa sem falhas. */
  fullAt?: string;
}

function readCursor(cursor: string | null | undefined): CesproCursor {
  if (!cursor) return {};
  try {
    const c = JSON.parse(cursor) as CesproCursor;
    return typeof c === "object" && c ? c : {};
  } catch {
    return {};
  }
}

const DAY = 24 * 3600 * 1000;

async function checkRobots(ctx: CollectorContext, portal: string) {
  for (const [origin, path] of [
    ["https://cespro.com.br", "/_data/api.php?operacao=content-pesquisa"],
    [portal, "/pesquisaLegislacao.php?busca=t"],
  ] as const) {
    const res = await ctx.fetch(`${origin}/robots.txt`, { headers: { Accept: "text/plain" } });
    if (res.status >= 500) throw new Error(`robots.txt de ${origin} respondeu HTTP ${res.status}.`);
    if (!res.ok) continue; // sem robots.txt (404) não há restrição
    const type = res.headers.get("content-type") ?? "";
    const text = await res.text();
    // O portal devolve robots.txt vazio como text/html; corpo HTML não é um robots.txt válido.
    if (/html/i.test(type) && /<html/i.test(text)) continue;
    if (!isAllowed(parseRobots(text, USER_AGENT), path)) {
      throw new Error(`robots.txt de ${origin} não permite ${path}; coleta interrompida.`);
    }
  }
}

export const cesproLegislacaoCollector: Collector<CesproNorm> = {
  key: "cespro.legislacao",
  sourceSlug: "legislacao-gravatai",
  agent: "legislativo",
  description:
    "Leis, leis complementares, emendas à Lei Orgânica e decretos do Portal de Legislação oficial (CESPRO).",
  // Servidor lento e compartilhado: um pedido a cada 3 s.
  minRequestIntervalMs: 3000,
  requestTimeoutMs: 90_000,
  async run(ctx) {
    const cfg = ctx.config ?? {};
    const cdMunicipio =
      typeof cfg.cdMunicipio === "string" && /^\d+$/.test(cfg.cdMunicipio)
        ? cfg.cdMunicipio
        : CESPRO_DEFAULT_MUNICIPIO;
    const portal =
      typeof cfg.portalUrl === "string" && /^https:\/\/[a-z0-9.-]+$/i.test(cfg.portalUrl)
        ? cfg.portalUrl
        : CESPRO_DEFAULT_PORTAL;
    const fullEveryDays =
      typeof cfg.coletaCompletaDias === "number" && cfg.coletaCompletaDias > 0
        ? cfg.coletaCompletaDias
        : 7;
    const now = ctx.now?.() ?? new Date();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
    const cursor = readCursor(ctx.cursor);
    const full =
      cfg.completa === true ||
      !cursor.fullAt ||
      now.getTime() - new Date(`${cursor.fullAt}T12:00:00-03:00`).getTime() >= fullEveryDays * DAY;

    await checkRobots(ctx, portal);

    const records: CollectedRecord<CesproNorm>[] = [];
    const warnings: string[] = [];
    const seen = new Set<string>();
    let complete = true;
    const year = Number(today.slice(0, 4));

    for (const type of CESPRO_TYPES) {
      let pages = 1;
      // Simulação: só a primeira página de cada tipo (a coleta completa leva perto de 1 hora).
      const limit = ctx.dryRun ? 1 : full ? Number.POSITIVE_INFINITY : type.dailyPages;
      for (let page = 1; page <= Math.min(pages, limit); page++) {
        const qs = cesproSearchQuery(cdMunicipio, type.cdTipo, page, year);
        const url = `${CESPRO_API_URL}?${qs}&operacao=content-pesquisa`;
        let body: Record<string, unknown>;
        try {
          const res = await ctx.fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ ID: Number(cdMunicipio), lmdp: 0 }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          body = (await res.json()) as Record<string, unknown>;
        } catch (e) {
          complete = false;
          warnings.push(
            `${type.kind}: página ${page} não respondeu (${e instanceof Error ? e.message : String(e)}); o restante deste tipo fica para a próxima coleta.`,
          );
          break;
        }
        const list = body.dados_legislacao_resultado_pesquisa_json;
        const pag = parseCesproPagination(body.dados_paginacao_resultado_new);
        if (!pag || (list !== "" && (typeof list !== "object" || list === null))) {
          throw new CesproFormatError(
            `Resposta do Portal de Legislação fora do formato esperado (${type.kind}, página ${page}).`,
          );
        }
        if (page === 1) {
          pages = pag.pages;
          if (pag.total === 0) {
            warnings.push(`${type.kind}: a fonte não listou nenhuma norma.`);
          }
        }
        const items = Object.values((list || {}) as Record<string, CesproItem>);
        if (items.length === 0) break;
        for (const item of items) {
          const norm = toCesproNorm(item, type, portal, cdMunicipio);
          if (typeof norm === "string") {
            warnings.push(`${type.kind}: ${norm}.`);
            continue;
          }
          const externalId = `cespro:${cdMunicipio}:${norm.id}`;
          if (seen.has(externalId)) continue;
          seen.add(externalId);
          records.push({
            externalId,
            url: norm.url,
            title: norm.title,
            publishedAt: norm.date ? new Date(`${norm.date}T12:00:00-03:00`) : undefined,
            data: norm,
          });
        }
      }
    }

    return {
      records,
      warnings: warnings.slice(0, 50),
      nextCursor: JSON.stringify({
        fullAt: full && complete && !ctx.dryRun ? today : cursor.fullAt,
      } satisfies CesproCursor),
    };
  },
};
