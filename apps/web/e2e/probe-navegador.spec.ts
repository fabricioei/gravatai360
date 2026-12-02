import http from "node:http";
import type { AddressInfo } from "node:net";
import { chromium, expect, test } from "@playwright/test";
// @ts-expect-error script .mjs sem tipos (roda no contêiner do Playwright no VPS)
import * as sonda from "../../../infra/probe-navegador/probe-navegador.mjs";

/**
 * Sonda com navegador contra um portal falso montado por JavaScript, no formato do Atende.Net:
 * a página inicial chega vazia e o menu vem de uma chamada fetch.
 */
test("sonda com navegador registra as chamadas do portal e segue links montados por JavaScript", async ({}, info) => {
  test.skip(info.project.name !== "desktop", "roda uma vez");
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    const html = (body: string) => {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(body);
    };
    if (req.url === "/robots.txt") {
      res.setHeader("content-type", "text/plain");
      return res.end("User-agent: *\nDisallow: rot=\nCrawl-delay: 1");
    }
    if (req.url === "/api/menu")
      return res.end(
        JSON.stringify({
          itens: [
            { nome: "Licitações", href: "/transparencia/licitacoes" },
            { nome: "Notícias", href: "/noticias" },
            { nome: "Estilo", href: "/css_padrao.php" },
          ],
        }),
      );
    if (req.url?.startsWith("/api/licitacoes?rot=")) return res.end("{}");
    if (req.url === "/")
      return html(`<title>Portal</title><div id="m"></div><script>
        fetch('/api/menu').then(r => r.json()).then(d => {
          document.getElementById('m').innerHTML = d.itens.map(i => '<a href="' + i.href + '">' + i.nome + '</a>').join('');
        });</script>`);
    if (req.url === "/transparencia/licitacoes")
      return html(`<title>Licitações</title><script>fetch('/api/licitacoes?rot=1')</script>`);
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const waits: number[] = [];
  try {
    const report = await sonda.probeWithBrowser({
      chromium,
      targets: [{ name: "Portal falso", url: base }],
      maxPages: 5,
      sleep: async (ms: number) => {
        waits.push(ms);
      },
    });
    const t = report.targets[0];
    expect(t.robots.crawlDelay).toBe(1);
    expect(waits.every((w) => w === 1000)).toBe(true);
    expect(t.calls.map((c: { url: string }) => c.url)).toEqual([`${base}api/menu`]);
    expect(t.calls[0].shape).toEqual({ itens: [{ nome: "string", href: "string" }, "(3 itens)"] });
    expect(t.pages.map((p: { url: string }) => p.url)).toEqual([
      base,
      `${base}transparencia/licitacoes`,
    ]);
    expect(t.blocked.map((b: { url: string }) => b.url)).toEqual([`${base}api/licitacoes?rot=1`]);
    expect(hits).not.toContain("/api/licitacoes?rot=1");
    expect(hits).not.toContain("/css_padrao.php");
    expect(hits).not.toContain("/noticias");
    expect(sonda.toMarkdown(report)).toContain("Chamadas interrompidas pelo robots.txt (1)");
  } finally {
    server.close();
  }
});
