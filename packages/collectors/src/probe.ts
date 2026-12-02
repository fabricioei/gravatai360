import { extractLinks, extractTitle, fileKind, type PageLink } from "./html";
import { USER_AGENT } from "./http";
import { isAllowed, parseRobots, type RobotsRules } from "./robots";

/**
 * Sondagem de fontes públicas: descobre, sem presumir nada, o que cada portal expõe
 * (páginas, arquivos estruturados, APIs referenciadas, regras de robots.txt).
 * O relatório gerado orienta a escolha entre coletor automático e importação manual.
 */

export const PROBE_KEYWORDS = [
  "vereador",
  "parlamentar",
  "mesa diretora",
  "proposi",
  "projeto",
  "materia",
  "matéria",
  "votac",
  "votaç",
  "sess",
  "pauta",
  "ata",
  "legisla",
  "lei",
  "decreto",
  "diario",
  "diário",
  "transpar",
  "dados abertos",
  "api",
  "prefeit",
  "secretari",
  "licita",
  "contrat",
];

export interface ProbeTarget {
  name: string;
  url: string;
}

/** Portais municipais registrados no seed (mesmos endereços de public_sources). */
export const DEFAULT_PROBE_TARGETS: ProbeTarget[] = [
  { name: "Câmara Municipal (Atende.Net)", url: "https://camaragravatai.atende.net/" },
  { name: "Prefeitura (Atende.Net)", url: "https://gravatai.atende.net/" },
  { name: "Portal da Prefeitura", url: "https://gravatai.rs.gov.br/" },
];

export interface ProbedPage {
  url: string;
  status: number | null;
  contentType: string | null;
  bytes: number;
  title: string | null;
  finalUrl: string | null;
  error?: string;
  skippedByRobots?: boolean;
  relevantLinks: PageLink[];
  files: { url: string; kind: string; text: string }[];
  externalHosts: string[];
  /** Indícios de aplicação JavaScript (conteúdo carregado depois, provável API interna). */
  scriptHints: string[];
}

export interface ProbeTargetReport {
  target: ProbeTarget;
  robots: { status: number | null; rules: RobotsRules | null; raw: string | null };
  pages: ProbedPage[];
}

export interface ProbeReport {
  generatedAt: string;
  userAgent: string;
  targets: ProbeTargetReport[];
  checks: { name: string; url: string; ok: boolean; detail: string }[];
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Arquivos de layout (estilo, script, imagem, fonte): nunca são páginas de dados. */
const ASSET_RE =
  /\.(css|js|mjs|map|png|jpe?g|gif|svg|ico|webp|avif|bmp|woff2?|ttf|otf|eot|mp4|mp3|webm)$/i;

/** Links de modelo não preenchidos ou quebrados ({{x}}, ${x}, undefined…). */
const BROKEN_RE = /(\{\{|\}\}|%7b%7b|%7d%7d|\$\{|%24%7b|\/undefined(\/|$)|\/null(\/|$)|\[object)/i;

export function isAssetOrBroken(url: string) {
  const u = new URL(url);
  return (
    ASSET_RE.test(u.pathname) ||
    // Estilos e scripts gerados por PHP (ex.: Atende.Net css_padrao.php)
    /(^|\/)(css|js|style|estilo|script)s?[_-][^/]*\.(php|aspx?|jsp)$/i.test(u.pathname) ||
    /favicon|apple-touch-icon|manifest\.json$/i.test(u.pathname) ||
    BROKEN_RE.test(url)
  );
}

function words(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Palavras que mais interessam (licitações e contratos vêm primeiro na fila). */
const PRIORITY: [string, number][] = [
  ["licita", 10],
  ["contrat", 10],
  ["pregao", 8],
  ["compra", 6],
  ["fornecedor", 6],
  ["dispensa", 6],
  ["transpar", 5],
  ["dados", 3],
];

/**
 * Pontuação do link: 0 = irrelevante. Palavras-chave casam pelo início de cada palavra do texto/URL
 * (assim "ata" não casa com "data", nem "api" com "capital").
 */
export function linkScore(link: PageLink) {
  if (isAssetOrBroken(link.url)) return 0;
  const ws = words(`${link.url} ${link.text}`);
  const keys = PROBE_KEYWORDS.map((k) => words(k).join(" "));
  const joined = ` ${ws.join(" ")}`;
  const relevant = keys.some((k) => joined.includes(` ${k}`));
  if (!relevant) return 0;
  let score = 1;
  for (const [k, w] of PRIORITY) if (ws.some((x) => x.startsWith(k))) score = Math.max(score, w);
  return score;
}

function isRelevant(link: PageLink) {
  return linkScore(link) > 0;
}

async function fetchPage(fetcher: Fetcher, url: string, maxBytes = 3_000_000) {
  const res = await fetcher(url, { redirect: "follow" });
  const contentType = res.headers.get("content-type");
  const buf = new Uint8Array(await res.arrayBuffer()).slice(0, maxBytes);
  const charset = /charset=([\w-]+)/i.exec(contentType ?? "")?.[1]?.toLowerCase();
  let text = "";
  try {
    text = new TextDecoder(charset && charset !== "utf8" ? charset : "utf-8").decode(buf);
  } catch {
    text = new TextDecoder("utf-8").decode(buf);
  }
  return { res, contentType, bytes: buf.byteLength, text };
}

function emptyPage(url: string): ProbedPage {
  return {
    url,
    status: null,
    contentType: null,
    bytes: 0,
    title: null,
    finalUrl: null,
    relevantLinks: [],
    files: [],
    externalHosts: [],
    scriptHints: [],
  };
}

/** Mensagem de erro com a causa de rede (ex.: "fetch failed" → ENOTFOUND, ECONNREFUSED, certificado). */
export function describeError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const cause = (e as { cause?: { code?: string; message?: string } }).cause;
  const extra = cause ? ` (${[cause.code, cause.message].filter(Boolean).join(": ")})` : "";
  return `${e.name}: ${e.message}${extra}`;
}

async function probePage(
  fetcher: Fetcher,
  url: string,
  robots: RobotsRules | null,
): Promise<ProbedPage> {
  const u = new URL(url);
  const base = emptyPage(url);
  if (robots && !isAllowed(robots, u.pathname + u.search))
    return { ...base, skippedByRobots: true };
  try {
    const { res, contentType, bytes, text } = await fetchPage(fetcher, url);
    const page: ProbedPage = {
      ...base,
      status: res.status,
      contentType,
      bytes,
      finalUrl: res.url || url,
    };
    if (!/html|xml/i.test(contentType ?? "")) return page;
    page.title = extractTitle(text);
    const links = extractLinks(text, page.finalUrl ?? url);
    const host = new URL(page.finalUrl ?? url).host;
    page.relevantLinks = links
      .filter((l) => new URL(l.url).host === host && isRelevant(l) && !fileKind(l.url))
      .sort((a, b) => linkScore(b) - linkScore(a))
      .slice(0, 80);
    page.files = links
      .map((l) => ({ ...l, kind: fileKind(l.url) }))
      .filter((l): l is PageLink & { kind: string } => Boolean(l.kind))
      .slice(0, 80);
    page.externalHosts = [
      ...new Set(links.map((l) => new URL(l.url).host).filter((h) => h !== host)),
    ]
      .sort()
      .slice(0, 40);
    const hints = new Set<string>();
    for (const m of text.matchAll(
      /["'`](\/?[\w./-]*(?:api|rest|ws|json|service)[\w./-]*)["'`]/gi,
    )) {
      const v = m[1]!;
      if (v.length > 4 && v.length < 120 && !/\.(css|png|jpe?g|svg|gif|woff2?)$/i.test(v))
        hints.add(v);
    }
    page.scriptHints = [...hints].slice(0, 30);
    return page;
  } catch (e) {
    return { ...base, error: describeError(e) };
  }
}

export async function runProbe(opts: {
  targets?: ProbeTarget[];
  fetcher: Fetcher;
  maxPagesPerTarget?: number;
  log?: (msg: string) => void;
  /** Para testes: espera entre páginas (respeita o Crawl-delay do robots.txt). */
  sleep?: (ms: number) => Promise<void>;
}): Promise<ProbeReport> {
  const targets = opts.targets ?? DEFAULT_PROBE_TARGETS;
  const max = opts.maxPagesPerTarget ?? 25;
  const log = opts.log ?? (() => {});
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const report: ProbeReport = {
    generatedAt: new Date().toISOString(),
    userAgent: USER_AGENT,
    targets: [],
    checks: [],
  };

  for (const target of targets) {
    log(`Sondando ${target.name} (${target.url})`);
    const robotsUrl = new URL("/robots.txt", target.url).toString();
    let robots: ProbeTargetReport["robots"] = { status: null, rules: null, raw: null };
    try {
      const r = await fetchPage(opts.fetcher, robotsUrl, 200_000);
      robots = {
        status: r.res.status,
        raw: r.res.ok ? r.text.slice(0, 5000) : null,
        rules: r.res.ok ? parseRobots(r.text, USER_AGENT) : null,
      };
    } catch (e) {
      robots.raw = `erro: ${describeError(e)}`;
    }
    const delayMs = Math.min(60, robots.rules?.crawlDelay ?? 0) * 1000;
    if (delayMs) log(`  Crawl-delay de ${delayMs / 1000}s respeitado`);
    const pages: ProbedPage[] = [];
    if (delayMs) await sleep(delayMs);
    const home = await probePage(opts.fetcher, target.url, robots.rules);
    pages.push(home);
    const seen = new Set([target.url, home.finalUrl ?? target.url]);
    // Fila por prioridade: licitações/contratos primeiro; depois a ordem em que apareceram.
    const queue: { url: string; score: number; order: number }[] = [];
    let order = 0;
    const enqueue = (links: PageLink[]) => {
      for (const l of links) {
        if (seen.has(l.url) || queue.length >= 300 || queue.some((q) => q.url === l.url)) continue;
        const u = new URL(l.url);
        // Não gasta o limite com o que o robots.txt proíbe: só registra no relatório.
        if (robots.rules && !isAllowed(robots.rules, u.pathname + u.search)) {
          seen.add(l.url);
          pages.push({ ...emptyPage(l.url), skippedByRobots: true });
          continue;
        }
        queue.push({ url: l.url, score: linkScore(l), order: order++ });
      }
      queue.sort((a, b) => b.score - a.score || a.order - b.order);
    };
    enqueue(home.relevantLinks);
    let fetched = 1;
    while (queue.length && fetched < max) {
      const next = queue.shift()!.url;
      if (seen.has(next)) continue;
      seen.add(next);
      if (delayMs) await sleep(delayMs);
      log(`  ${next}`);
      const page = await probePage(opts.fetcher, next, robots.rules);
      pages.push(page);
      fetched++;
      enqueue(page.relevantLinks);
    }
    report.targets.push({ target, robots, pages });
  }
  return report;
}

/** Relatório legível (Markdown) para revisão humana e para orientar os coletores. */
export function probeReportToMarkdown(r: ProbeReport): string {
  const lines: string[] = [];
  lines.push(`# Relatório de sondagem de fontes — ${r.generatedAt}`, "");
  lines.push(`User-Agent: \`${r.userAgent}\``, "");
  if (r.checks.length) {
    lines.push(
      "## Verificações",
      "",
      "| Verificação | Resultado | Detalhe |",
      "| --- | --- | --- |",
    );
    for (const c of r.checks)
      lines.push(`| ${c.name} | ${c.ok ? "ok" : "falhou"} | ${c.detail.replace(/\|/g, "/")} |`);
    lines.push("");
  }
  for (const t of r.targets) {
    lines.push(`## ${t.target.name}`, "", `Endereço: ${t.target.url}`, "");
    lines.push(
      `robots.txt: HTTP ${t.robots.status ?? "sem resposta"}` +
        (t.robots.rules
          ? ` · Disallow: ${t.robots.rules.disallow.join(", ") || "nenhum"}${t.robots.rules.crawlDelay ? ` · Crawl-delay: ${t.robots.rules.crawlDelay}s` : ""}`
          : ""),
      "",
    );
    for (const p of t.pages) {
      lines.push(`### ${p.title ?? p.url}`, "");
      lines.push(
        `- URL: ${p.url}${p.finalUrl && p.finalUrl !== p.url ? ` → ${p.finalUrl}` : ""}`,
        `- Resposta: ${p.skippedByRobots ? "não acessada (robots.txt)" : p.error ? `erro (${p.error})` : `HTTP ${p.status} · ${p.contentType ?? "?"} · ${p.bytes} bytes`}`,
      );
      if (p.files.length)
        lines.push(
          `- Arquivos: ${p.files.map((f) => `[${f.kind}] ${f.text || ""} ${f.url}`).join("; ")}`,
        );
      if (p.relevantLinks.length)
        lines.push(
          `- Links relevantes (${p.relevantLinks.length}): ${p.relevantLinks
            .slice(0, 25)
            .map((l) => `${l.text || "(sem texto)"} → ${l.url}`)
            .join("; ")}`,
        );
      if (p.scriptHints.length)
        lines.push(`- Indícios de API em scripts: ${p.scriptHints.join(", ")}`);
      if (p.externalHosts.length)
        lines.push(`- Domínios externos citados: ${p.externalHosts.join(", ")}`);
      lines.push("");
    }
  }
  lines.push("## Dados completos (JSON)", "", "```json", JSON.stringify(r, null, 2), "```", "");
  return lines.join("\n");
}
