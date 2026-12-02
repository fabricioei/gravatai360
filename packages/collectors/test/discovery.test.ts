import { describe, expect, it } from "vitest";
import { parseLegislativeImport } from "@g360/shared";
import { extractLinks, extractTitle, fileKind } from "../src/html";
import { isAllowed, parseRobots } from "../src/robots";
import { probeReportToMarkdown, runProbe } from "../src/probe";
import { TseCandidateCollector, TseHeaderError, parseTseLine, titleCasePtBr } from "../src/tse";

describe("robots.txt", () => {
  const txt = `
User-agent: *
Disallow: /admin
Allow: /admin/publico
Disallow: /*.pdf$
Crawl-delay: 5

User-agent: OutroBot
Disallow: /
Sitemap: https://exemplo.test/sitemap.xml`;
  const rules = parseRobots(txt, "Gravatai360-Coletor/0.1");
  it("aplica o grupo * quando não há grupo específico", () => {
    expect(isAllowed(rules, "/")).toBe(true);
    expect(isAllowed(rules, "/admin/x")).toBe(false);
    expect(isAllowed(rules, "/admin/publico/y")).toBe(true); // regra mais longa vence
    expect(isAllowed(rules, "/doc/a.pdf")).toBe(false);
    expect(isAllowed(rules, "/doc/a.pdf?x=1")).toBe(true); // "$" ancora no fim
    expect(rules.crawlDelay).toBe(5);
    expect(rules.sitemaps).toEqual(["https://exemplo.test/sitemap.xml"]);
  });
  it("usa o grupo específico quando o agente aparece", () => {
    const r = parseRobots(txt, "OutroBot/1.0");
    expect(isAllowed(r, "/")).toBe(false);
  });
});

describe("extração de HTML", () => {
  const html = `<html><head><title> Câmara &amp; Cidade </title></head><body>
    <a href="/vereadores">Vereadores</a>
    <a href='proposicoes?ano=2026'>Proposições</a>
    <a href="https://outro.test/x">Externo</a>
    <a href="javascript:void(0)">x</a>
    <a href="/dados/votos.csv">Votos (CSV)</a></body></html>`;
  it("lê título e resolve links relativos", () => {
    expect(extractTitle(html)).toBe("Câmara & Cidade");
    const links = extractLinks(html, "https://camara.test/inicio/");
    expect(links.map((l) => l.url)).toEqual([
      "https://camara.test/vereadores",
      "https://camara.test/inicio/proposicoes?ano=2026",
      "https://outro.test/x",
      "https://camara.test/dados/votos.csv",
    ]);
    expect(links[0]!.text).toBe("Vereadores");
    expect(fileKind("https://camara.test/dados/votos.csv")).toBe("csv");
    expect(fileKind("https://camara.test/vereadores")).toBeNull();
  });
});

describe("sondagem", () => {
  it("respeita robots.txt e segue links relevantes do mesmo domínio", async () => {
    const pages: Record<string, { status: number; body: string; type?: string }> = {
      "https://camara.test/robots.txt": {
        status: 200,
        body: "User-agent: *\nDisallow: /privado",
        type: "text/plain",
      },
      "https://camara.test/": {
        status: 200,
        body: `<title>Início</title><a href="/vereadores">Vereadores</a><a href="/privado/vereadores">Restrito</a><a href="/contato">Contato</a><a href="/dados.json">Dados</a><script>fetch("/api/v1/proposicoes")</script>`,
      },
      "https://camara.test/vereadores": { status: 200, body: `<title>Vereadores</title>` },
    };
    const visited: string[] = [];
    const fetcher = async (url: string) => {
      visited.push(url);
      const p = pages[url] ?? { status: 404, body: "" };
      return new Response(p.body, {
        status: p.status,
        headers: { "content-type": p.type ?? "text/html; charset=utf-8" },
      });
    };
    const report = await runProbe({
      targets: [{ name: "Câmara teste", url: "https://camara.test/" }],
      fetcher,
    });
    const t = report.targets[0]!;
    expect(t.robots.rules?.disallow).toEqual(["/privado"]);
    expect(t.pages.map((p) => p.url)).toEqual([
      "https://camara.test/",
      "https://camara.test/vereadores",
      "https://camara.test/privado/vereadores",
    ]);
    expect(t.pages[2]!.skippedByRobots).toBe(true);
    expect(visited).not.toContain("https://camara.test/privado/vereadores");
    expect(t.pages[0]!.files.map((f) => f.kind)).toEqual(["json"]);
    expect(t.pages[0]!.scriptHints).toContain("/api/v1/proposicoes");
    expect(probeReportToMarkdown(report)).toContain("não acessada (robots.txt)");
  });
});

describe("conversor do TSE", () => {
  const header =
    '"DT_GERACAO";"ANO_ELEICAO";"SG_UF";"SG_UE";"NM_UE";"DS_CARGO";"SQ_CANDIDATO";"NM_CANDIDATO";"NM_URNA_CANDIDATO";"NR_PARTIDO";"SG_PARTIDO";"NM_PARTIDO";"DS_SIT_TOT_TURNO"';
  const row = (
    cargo: string,
    sq: string,
    nome: string,
    urna: string,
    sit: string,
    uf = "RS",
    ue = "CIDADE TESTE",
  ) =>
    `"01/01/2026";"2024";"${uf}";"0";"${ue}";"${cargo}";"${sq}";"${nome}";"${urna}";"99";"PTT";"PARTIDO DE TESTE";"${sit}"`;

  it("lê linhas no padrão do TSE", () => {
    expect(parseTseLine('"a";"b ""c""";"";"d;e"')).toEqual(["a", 'b "c"', "", "d;e"]);
    expect(titleCasePtBr("MARIA DA SILVA E SOUZA")).toBe("Maria da Silva e Souza");
  });

  it("recusa arquivo com cabeçalho diferente do esperado", () => {
    const c = new TseCandidateCollector({
      year: 2024,
      uf: "RS",
      municipality: "CIDADE TESTE",
      sourceUrl: "https://example.org/tse",
      termStart: "2025-01-01",
      termEnd: "2028-12-31",
    });
    expect(() => c.header('"ANO_ELEICAO";"SG_UF"')).toThrow(TseHeaderError);
  });

  it("gera importação só com eleitos do município, válida no formato g360", () => {
    const c = new TseCandidateCollector({
      year: 2024,
      uf: "RS",
      municipality: "Cidade Teste",
      sourceUrl: "https://example.org/tse",
      termStart: "2025-01-01",
      termEnd: "2028-12-31",
    });
    c.header(header);
    for (const l of [
      row("PREFEITO", "1", "ANA PREFEITA", "ANA", "ELEITO"),
      row("VICE-PREFEITO", "2", "BIA VICE", "BIA", "ELEITO"),
      row("VEREADOR", "3", "CAIO VEREADOR", "CAIO DO BAIRRO", "ELEITO POR QP"),
      row("VEREADOR", "4", "DUDA VEREADORA", "DUDA", "ELEITO POR MÉDIA"),
      row("VEREADOR", "5", "EDU SUPLENTE", "EDU", "SUPLENTE"),
      row("VEREADOR", "6", "FABI OUTRA CIDADE", "FABI", "ELEITO", "RS", "OUTRA"),
      row("VEREADOR", "7", "GUI OUTRO ESTADO", "GUI", "ELEITO", "SC"),
    ])
      c.row(l);
    const { data, summary } = c.result();
    expect(summary).toEqual({ MAYOR: 1, VICE_MAYOR: 1, COUNCILOR: 2 });
    expect(data.representatives!.map((r) => r.slug)).toEqual([
      "ana",
      "bia",
      "caio-do-bairro",
      "duda",
    ]);
    expect(data.parties).toEqual([{ acronym: "PTT", name: "Partido de Teste", tseNumber: 99 }]);
    const parsed = parseLegislativeImport(data);
    expect(parsed.ok).toBe(true);
  });
});
