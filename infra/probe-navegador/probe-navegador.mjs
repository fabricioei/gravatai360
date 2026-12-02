/**
 * Sondagem com navegador (Chromium headless) para portais montados por JavaScript, como o Atende.Net.
 * Abre cada página como um visitante, espera o conteúdo carregar e registra:
 *  - as chamadas XHR/fetch que o próprio portal faz (endereço, método, status, tipo, tamanho, amostra);
 *  - os links que aparecem depois que o JavaScript monta a página.
 * Visita primeiro as páginas de licitações e contratos. Não preenche formulários nem clica em nada.
 *
 * Respeita o robots.txt: páginas bloqueadas não são abertas, e chamadas do portal para endereços
 * bloqueados são interrompidas e só aparecem no relatório como "bloqueada". Também respeita o Crawl-delay.
 *
 * Rodar no VPS (ver docs/VALIDACAO-VPS-FASE2.md):
 *   docker run --rm --ipc=host -v "$PWD/infra/probe-navegador:/sonda:ro" -w /tmp \
 *     mcr.microsoft.com/playwright:v1.63.0-noble \
 *     sh -c "npm i -s --no-audit --no-fund playwright-core@1.63.0 >/dev/null && node /sonda/probe-navegador.mjs" \
 *     > relatorio-navegador.md
 *
 * Variáveis: PROBE_MAX_PAGES (padrão 12 por portal). Argumentos: URLs extras (https://...).
 * Progresso vai para stderr; o relatório (Markdown + JSON) vai para stdout. Não grava nada em banco.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export const USER_AGENT = "Gravatai360-Coletor/0.1 (+https://gravatai360.com.br/fontes)";

export const DEFAULT_TARGETS = [
  { name: "Câmara Municipal (Atende.Net)", url: "https://camaragravatai.atende.net/" },
  { name: "Prefeitura (Atende.Net)", url: "https://gravatai.atende.net/" },
];

const KEYWORDS = [
  "vereador",
  "parlamentar",
  "proposi",
  "projeto",
  "materia",
  "votac",
  "sess",
  "pauta",
  "ata",
  "legisla",
  "lei",
  "decreto",
  "diario",
  "transpar",
  "dados abertos",
  "api",
  "prefeit",
  "secretari",
  "licita",
  "contrat",
  "pregao",
  "compra",
  "fornecedor",
  "dispensa",
  "despesa",
  "receita",
  "empenho",
];
const PRIORITY = [
  ["licita", 10],
  ["contrat", 10],
  ["pregao", 8],
  ["compra", 6],
  ["fornecedor", 6],
  ["dispensa", 6],
  ["empenho", 5],
  ["despesa", 5],
  ["transpar", 5],
  ["dados", 3],
];
const ASSET_RE =
  /\.(css|js|mjs|map|png|jpe?g|gif|svg|ico|webp|avif|bmp|woff2?|ttf|otf|eot|mp4|mp3|webm|pdf|zip)$/i;
const STYLE_PHP_RE = /(^|\/)(css|js|style|estilo|script)s?[_-][^/]*\.(php|aspx?|jsp)$/i;
const BROKEN_RE = /(\{\{|\}\}|%7b%7b|%7d%7d|\$\{|%24%7b|\/undefined(\/|$)|\/null(\/|$)|\[object)/i;

const words = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export function linkScore(url, text = "") {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 0;
  }
  if (!/^https?:$/.test(u.protocol)) return 0;
  if (ASSET_RE.test(u.pathname) || STYLE_PHP_RE.test(u.pathname) || BROKEN_RE.test(url)) return 0;
  if (/favicon|apple-touch-icon/i.test(u.pathname)) return 0;
  const ws = words(`${u.pathname} ${u.search} ${text}`);
  const joined = ` ${ws.join(" ")}`;
  if (!KEYWORDS.some((k) => joined.includes(` ${words(k).join(" ")}`))) return 0;
  let score = 1;
  for (const [k, w] of PRIORITY) if (ws.some((x) => x.startsWith(k))) score = Math.max(score, w);
  return score;
}

/** robots.txt mínimo (mesmas regras de packages/collectors/src/robots.ts). */
export function parseRobots(text, userAgent = USER_AGENT) {
  const ua = userAgent.toLowerCase();
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const idx = line.indexOf(":");
    if (!line || idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent)
        groups.push((current = { agents: [], allow: [], disallow: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" && value) current.allow.push(value);
    else if (key === "disallow" && value) current.disallow.push(value);
    else if (key === "crawl-delay" && Number.isFinite(Number(value))) current.delay = Number(value);
  }
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && ua.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  return {
    allow: chosen.flatMap((g) => g.allow),
    disallow: chosen.flatMap((g) => g.disallow),
    crawlDelay: chosen.find((g) => g.delay !== undefined)?.delay,
  };
}

function toRegex(raw) {
  const pattern = raw.startsWith("/") || raw.startsWith("*") ? raw : `*${raw}`;
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

export function isAllowed(rules, url) {
  if (!rules) return true;
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best = null;
  for (const [list, allow] of [
    [rules.allow, true],
    [rules.disallow, false],
  ])
    for (const p of list)
      if (
        toRegex(p).test(path) &&
        (!best || p.length > best.len || (p.length === best.len && allow))
      )
        best = { len: p.length, allow };
  return best ? best.allow : true;
}

/** Mostra a estrutura de um JSON sem copiar dados (só chaves e tipos), para orientar o coletor. */
export function jsonShape(value, depth = 0) {
  if (depth > 3) return "…";
  if (Array.isArray(value))
    return value.length ? [jsonShape(value[0], depth + 1), `(${value.length} itens)`] : [];
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value).slice(0, 25)) out[k] = jsonShape(value[k], depth + 1);
    return out;
  }
  return value === null ? "null" : typeof value;
}

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

export async function probeWithBrowser({
  chromium,
  targets,
  maxPages = 12,
  log = () => {},
  sleep = sleepMs,
}) {
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const report = { generatedAt: new Date().toISOString(), userAgent: USER_AGENT, targets: [] };
  try {
    for (const target of targets) {
      log(`Sondando ${target.name} (${target.url})`);
      const context = await browser.newContext({ userAgent: USER_AGENT, locale: "pt-BR" });
      const t = { target, robots: null, robotsError: null, pages: [], calls: [], blocked: [] };
      try {
        const r = await context.request.get(new URL("/robots.txt", target.url).toString(), {
          timeout: 30_000,
        });
        if (r.ok()) t.robots = parseRobots(await r.text());
      } catch (e) {
        t.robotsError = String(e?.message ?? e).slice(0, 300);
      }
      const delay = Math.min(60, t.robots?.crawlDelay ?? 0) * 1000;
      const host = new URL(target.url).host;
      const seenCalls = new Set();

      await context.route("**/*", async (route) => {
        const req = route.request();
        const type = req.resourceType();
        if (["image", "media", "font"].includes(type)) return route.abort();
        if (!isAllowed(t.robots, req.url())) {
          if (t.blocked.length < 100)
            t.blocked.push({ url: req.url(), type, method: req.method() });
          return route.abort();
        }
        return route.continue();
      });
      context.on("response", async (res) => {
        const req = res.request();
        const type = req.resourceType();
        if (type !== "xhr" && type !== "fetch") return;
        const key = `${req.method()} ${req.url().split("?")[0]}`;
        if (seenCalls.has(key) || t.calls.length >= 150) return;
        seenCalls.add(key);
        const call = {
          method: req.method(),
          url: req.url(),
          status: res.status(),
          contentType: res.headers()["content-type"] ?? null,
          postData: req.postData()?.slice(0, 500) ?? null,
          bytes: null,
          shape: null,
          textSample: null,
        };
        t.calls.push(call);
        try {
          const body = await res.body();
          call.bytes = body.length;
          const text = body.toString("utf8");
          if (/json/i.test(call.contentType ?? "") || /^\s*[[{]/.test(text)) {
            try {
              call.shape = jsonShape(JSON.parse(text));
            } catch {
              call.textSample = text.slice(0, 300);
            }
          } else call.textSample = text.replace(/\s+/g, " ").slice(0, 300);
        } catch {
          /* resposta sem corpo (redirecionamento) */
        }
      });

      const queue = [{ url: target.url, score: 99, order: 0 }];
      const seen = new Set();
      let order = 1;
      const page = await context.newPage();
      while (queue.length && t.pages.length < maxPages) {
        queue.sort((a, b) => b.score - a.score || a.order - b.order);
        const { url } = queue.shift();
        if (seen.has(url)) continue;
        seen.add(url);
        if (!isAllowed(t.robots, url)) {
          t.pages.push({ url, skippedByRobots: true });
          continue;
        }
        if (delay) await sleep(delay);
        log(`  ${url}`);
        const p = {
          url,
          finalUrl: null,
          status: null,
          title: null,
          error: null,
          links: [],
          frames: [],
        };
        try {
          const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
          p.status = res?.status() ?? null;
          await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
          p.finalUrl = page.url();
          p.title = (await page.title()).slice(0, 200);
          p.frames = page
            .frames()
            .map((f) => f.url())
            .filter((u) => u && u !== "about:blank" && u !== p.finalUrl)
            .slice(0, 10);
          const links = [];
          for (const f of page.frames()) {
            const found = await f
              .$$eval("a[href]", (as) =>
                as.map((a) => ({
                  url: a.href,
                  text: (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120),
                })),
              )
              .catch(() => []);
            links.push(...found);
          }
          const unique = new Map();
          for (const l of links) {
            const clean = l.url.split("#")[0];
            const score = linkScore(clean, l.text);
            if (!score) continue;
            const prev = unique.get(clean);
            if (!prev || (!prev.text && l.text))
              unique.set(clean, { url: clean, text: l.text, score });
          }
          p.links = [...unique.values()].sort((a, b) => b.score - a.score).slice(0, 80);
          for (const l of p.links)
            if (
              new URL(l.url).host === host &&
              !seen.has(l.url) &&
              !queue.some((q) => q.url === l.url)
            )
              queue.push({ url: l.url, score: l.score, order: order++ });
        } catch (e) {
          p.error = String(e?.message ?? e)
            .split("\n")[0]
            .slice(0, 300);
        }
        t.pages.push(p);
      }
      await context.close();
      report.targets.push(t);
    }
  } finally {
    await browser.close();
  }
  return report;
}

export function toMarkdown(r) {
  const L = [
    `# Sondagem com navegador — ${r.generatedAt}`,
    "",
    `User-Agent: \`${r.userAgent}\``,
    "",
  ];
  for (const t of r.targets) {
    L.push(`## ${t.target.name}`, "", `Endereço: ${t.target.url}`, "");
    L.push(
      t.robots
        ? `robots.txt: Disallow: ${t.robots.disallow.join(", ") || "nenhum"}${t.robots.crawlDelay ? ` · Crawl-delay: ${t.robots.crawlDelay}s` : ""}`
        : `robots.txt: não lido${t.robotsError ? ` (${t.robotsError})` : ""}`,
      "",
    );
    L.push(`### Chamadas XHR/fetch feitas pelo portal (${t.calls.length})`, "");
    if (!t.calls.length) L.push("Nenhuma.", "");
    for (const c of t.calls) {
      L.push(
        `- \`${c.method} ${c.url}\` → HTTP ${c.status} · ${c.contentType ?? "?"} · ${c.bytes ?? "?"} bytes`,
      );
      if (c.postData) L.push(`  - corpo enviado: \`${c.postData.replace(/`/g, "'")}\``);
      if (c.shape) L.push(`  - estrutura: \`${JSON.stringify(c.shape).slice(0, 600)}\``);
      else if (c.textSample) L.push(`  - início: ${c.textSample.replace(/[`|]/g, "'")}`);
    }
    L.push("");
    if (t.blocked.length) {
      L.push(`### Chamadas interrompidas pelo robots.txt (${t.blocked.length})`, "");
      for (const b of t.blocked.slice(0, 40)) L.push(`- \`${b.method} ${b.url}\` (${b.type})`);
      L.push("");
    }
    L.push("### Páginas", "");
    for (const p of t.pages) {
      if (p.skippedByRobots) {
        L.push(`- ${p.url}: não aberta (robots.txt)`);
        continue;
      }
      L.push(
        `- **${p.title || "(sem título)"}** ${p.url}${p.finalUrl && p.finalUrl !== p.url ? ` → ${p.finalUrl}` : ""}: ${p.error ? `erro (${p.error})` : `HTTP ${p.status}`}`,
      );
      if (p.frames?.length) L.push(`  - quadros (iframes): ${p.frames.join(", ")}`);
      if (p.links?.length)
        L.push(
          `  - links (${p.links.length}): ${p.links
            .slice(0, 30)
            .map((l) => `${l.text || "(sem texto)"} → ${l.url}`)
            .join("; ")}`,
        );
    }
    L.push("");
  }
  L.push("## Dados completos (JSON)", "", "```json", JSON.stringify(r, null, 2), "```", "");
  return L.join("\n");
}

// Execução direta (no contêiner do Playwright)
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const require = createRequire(`${process.cwd()}/`);
  const { chromium } = require("playwright-core");
  const extra = process.argv
    .slice(2)
    .filter((a) => /^https:\/\//.test(a))
    .map((url) => ({ name: `Informada: ${new URL(url).host}`, url }));
  const report = await probeWithBrowser({
    chromium,
    targets: [...DEFAULT_TARGETS, ...extra],
    maxPages: Number(process.env.PROBE_MAX_PAGES ?? 12),
    log: (m) => process.stderr.write(`${m}\n`),
  });
  process.stdout.write(toMarkdown(report));
}
