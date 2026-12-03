/**
 * Sondagem das fontes municipais. Rodar no VPS (o ambiente de desenvolvimento em nuvem não
 * alcança os portais Atende.Net):
 *
 *   docker compose -f docker-compose.prod.yml run --rm --no-deps -T worker pnpm -s probe > relatorio-fontes.md
 *
 * Progresso vai para stderr; o relatório (Markdown + JSON completo) vai para stdout.
 * Argumentos opcionais: URLs extras a sondar (ex.: pnpm probe https://exemplo.gov.br/).
 * Não grava nada no banco. Respeita o Crawl-delay do robots.txt (10 s no Atende.Net: cerca de 5 min por
 * portal com 25 páginas), ignora CSS/JS/imagens e links quebrados e visita licitações/contratos primeiro.
 * PROBE_MAX_PAGES muda o limite de páginas por portal.
 */
import {
  DEFAULT_PROBE_TARGETS,
  createPoliteFetch,
  probeReportToMarkdown,
  runProbe,
  type ProbeReport,
} from "@g360/collectors";

const politeFetch = createPoliteFetch({ minIntervalMs: 2000, timeoutMs: 30_000 });
const log = (msg: string) => process.stderr.write(`${msg}\n`);

const extra = process.argv
  .slice(2)
  .filter((a) => /^https:\/\//.test(a))
  .map((url) => ({ name: `Informada: ${new URL(url).host}`, url }));

async function check(
  name: string,
  url: string,
  evaluate: (body: unknown) => { ok: boolean; detail: string },
): Promise<ProbeReport["checks"][number]> {
  try {
    const res = await politeFetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return { name, url, ok: false, detail: `HTTP ${res.status}` };
    return { name, url, ...evaluate(await res.json()) };
  } catch (e) {
    return { name, url, ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

const report = await runProbe({
  targets: [...DEFAULT_PROBE_TARGETS, ...extra],
  fetcher: politeFetch,
  maxPagesPerTarget: Number(process.env.PROBE_MAX_PAGES ?? 25),
  log,
});

log("Verificando código IBGE e catálogo do TSE…");
report.checks.push(
  await check(
    "Código IBGE 4309209 = Gravataí/RS",
    "https://servicodados.ibge.gov.br/api/v1/localidades/municipios/4309209",
    (b) => {
      const m = b as {
        nome?: string;
        microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } };
      };
      const uf = m.microrregiao?.mesorregiao?.UF?.sigla;
      return {
        ok: m.nome === "Gravataí" && uf === "RS",
        detail: `nome=${m.nome ?? "?"} uf=${uf ?? "?"}`,
      };
    },
  ),
  await check(
    "Catálogo do TSE lista arquivos de candidatos 2024",
    "https://dadosabertos.tse.jus.br/api/3/action/package_search?q=candidatos%202024&rows=10",
    (b) => {
      const r = b as {
        success?: boolean;
        result?: { results?: { name?: string; resources?: { url?: string }[] }[] };
      };
      const urls = (r.result?.results ?? [])
        .flatMap((p) => (p.resources ?? []).map((x) => x.url ?? ""))
        .filter((u) => /consulta_cand_2024/i.test(u));
      const pages = (r.result?.results ?? []).map((p) => p.name).join(", ");
      return {
        ok: Boolean(r.success) && urls.length > 0,
        detail: urls.length ? `arquivos: ${urls.join(" ")}` : `conjuntos: ${pages || "nenhum"}`,
      };
    },
  ),
);

process.stdout.write(probeReportToMarkdown(report));
log("Concluído.");
