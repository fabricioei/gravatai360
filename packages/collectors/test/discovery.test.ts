import { describe, expect, it } from "vitest";
import { parseLegislativeImport } from "@g360/shared";
import { extractLinks, extractTitle, fileKind } from "../src/html";
import { isAllowed, parseRobots } from "../src/robots";
import { describeError, linkScore, probeReportToMarkdown, runProbe } from "../src/probe";
import {
  TseAssetsAggregator,
  TseCandidateCollector,
  TseHeaderError,
  TseVotesAggregator,
  parseTseLine,
  parseTseMoneyCents,
  titleCasePtBr,
} from "../src/tse";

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
  it("regra sem barra inicial vale em qualquer ponto (prudência)", () => {
    const r = parseRobots("User-agent: *\nDisallow: processo=", "x");
    expect(isAllowed(r, "/transparencia/?processo=12")).toBe(false);
    expect(isAllowed(r, "/transparencia/")).toBe(true);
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
      "https://camara.test/privado/vereadores",
      "https://camara.test/vereadores",
    ]);
    expect(t.pages[1]!.skippedByRobots).toBe(true);
    expect(visited).not.toContain("https://camara.test/privado/vereadores");
    expect(t.pages[0]!.files.map((f) => f.kind)).toEqual(["json"]);
    expect(t.pages[0]!.scriptHints).toContain("/api/v1/proposicoes");
    expect(probeReportToMarkdown(report)).toContain("não acessada (robots.txt)");
  });
});

describe("sondagem no formato do Atende.Net", () => {
  it("ignora layout e links quebrados, prioriza licitações/contratos e respeita Crawl-delay", async () => {
    const home = [
      `<link rel="stylesheet" href="/css/portal-transparencia.css">`,
      `<link rel="icon" href="/favicon.ico">`,
      `<script src="/js/legislativo.js"></script>`,
      `<a href="/autoatendimento/servicos/{{servico}}">Transparência</a>`,
      `<a href="/data/projeto">Projetos</a>`,
      `<a href="/transparencia/item/sessoes">Sessões</a>`,
      `<a href="/transparencia/item/licitacoes">Licitações</a>`,
      `<a href="/transparencia/?rot=1&aca=2">Contratos (bloqueado)</a>`,
      `<a href="/transparencia/item/contratos">Contratos</a>`,
      `<a href="/capital-social">Capital</a>`,
    ].join("");
    const visited: string[] = [];
    const fetcher = async (url: string) => {
      visited.push(url);
      if (url.endsWith("/robots.txt"))
        return new Response("User-agent: *\nDisallow: rot=\nDisallow: /*aca=\nCrawl-delay: 10", {
          headers: { "content-type": "text/plain" },
        });
      return new Response(url === "https://pm.test/" ? home : "<title>x</title>", {
        headers: { "content-type": "text/html" },
      });
    };
    const waits: number[] = [];
    const report = await runProbe({
      targets: [{ name: "PM", url: "https://pm.test/" }],
      fetcher,
      maxPagesPerTarget: 3,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    const fetched = report.targets[0]!.pages.filter((p) => !p.skippedByRobots).map((p) => p.url);
    expect(fetched).toEqual([
      "https://pm.test/",
      "https://pm.test/transparencia/item/licitacoes",
      "https://pm.test/transparencia/item/contratos",
    ]);
    expect(visited.some((u) => /\.(css|js|ico)$|\{\{|%7B%7B|capital|rot=/i.test(u))).toBe(false);
    expect(waits).toEqual([10_000, 10_000, 10_000]);
    const skipped = report.targets[0]!.pages.filter((p) => p.skippedByRobots);
    expect(skipped.map((p) => p.url)).toEqual(["https://pm.test/transparencia/?rot=1&aca=2"]);
  });

  it("pontua links e mostra a causa de erros de rede", () => {
    expect(linkScore({ url: "https://x.test/data/a", text: "" })).toBe(0);
    expect(linkScore({ url: "https://x.test/atas", text: "Atas" })).toBe(1);
    expect(linkScore({ url: "https://x.test/l", text: "Licitações" })).toBe(10);
    expect(linkScore({ url: "https://x.test/style.css", text: "licitação" })).toBe(0);
    expect(linkScore({ url: "https://x.test/css_padrao.php?x=1", text: "Transparência" })).toBe(0);
    expect(linkScore({ url: "https://x.test/transparencia.php", text: "Transparência" })).toBe(5);
    const err = new TypeError("fetch failed", {
      cause: { code: "ENOTFOUND", message: "getaddrinfo" },
    });
    expect(describeError(err)).toBe("TypeError: fetch failed (ENOTFOUND: getaddrinfo)");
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

  it("junta votos (turno decisivo) e bens declarados aos eleitos", () => {
    const c = new TseCandidateCollector({
      year: 2024,
      uf: "RS",
      municipality: "CIDADE TESTE",
      sourceUrl: "https://example.org/tse",
      termStart: "2025-01-01",
      termEnd: "2028-12-31",
    });
    c.header(`${header};"NR_CANDIDATO"`);
    c.row(`${row("PREFEITO", "1", "ANA PREFEITA", "ANA", "ELEITO")};"99"`);
    c.row(`${row("VEREADOR", "3", "CAIO VEREADOR", "CAIO", "ELEITO POR QP")};"99123"`);
    c.row(`${row("VEREADOR", "5", "EDU SUPLENTE", "EDU", "SUPLENTE")};"99555"`);
    expect([...c.electedIds()].sort()).toEqual(["1", "3"]);

    const votes = new TseVotesAggregator(c.electedIds());
    votes.header('"NR_TURNO";"SQ_CANDIDATO";"NR_ZONA";"QT_VOTOS_NOMINAIS"');
    for (const l of [
      '"1";"1";"71";"40000"',
      '"1";"1";"173";"20000"',
      '"2";"1";"71";"50000"',
      '"2";"1";"173";"30500"',
      '"1";"3";"71";"900"',
      '"1";"3";"173";"334"',
      '"1";"5";"71";"800"', // suplente: fora
    ])
      votes.row(l);
    expect(votes.result().get("1")).toEqual({ turn: 2, votes: 80500 });

    const assets = new TseAssetsAggregator(c.electedIds());
    assets.header('"SQ_CANDIDATO";"DS_TIPO_BEM_CANDIDATO";"VR_BEM_CANDIDATO"');
    for (const l of [
      '"3";"Casa";"150000,50"',
      '"3";"Veículo";"45.000,00"',
      '"3";"Outro";"valor ilegível"',
      '"5";"Casa";"1,00"',
    ])
      assets.row(l);
    expect(assets.rowsInvalid).toBe(1);
    expect(parseTseMoneyCents("1.234,5")).toBe(123450);
    expect(parseTseMoneyCents("-3")).toBeNull();

    const { data } = c.result({
      votes: votes.result(),
      votesSourceUrl: "https://example.org/tse-votos",
      assets: assets.result(),
      assetsSourceUrl: "https://example.org/tse-bens",
    });
    const [ana, caio] = data.representatives!;
    expect(ana!.elections).toEqual([
      {
        year: 2024,
        office: "MAYOR",
        turn: 2,
        candidateNumber: "99",
        party: "PTT",
        result: "Eleito",
        votes: 80500,
        votesSourceUrl: "https://example.org/tse-votos",
        tseCandidateId: "1",
        sourceUrl: "https://example.org/tse",
      },
    ]);
    expect(caio!.elections![0]).toMatchObject({
      votes: 1234,
      turn: 1,
      declaredAssetsTotal: "195000.50",
      declaredAssetsCount: 2,
      assetsSourceUrl: "https://example.org/tse-bens",
    });
    expect(caio!.elections![0]!.result).toBe("Eleito por quociente partidário");
    expect(caio!.terms![0]!.note).toBe("Eleito(a) em 2024");
    expect(parseLegislativeImport(data).ok).toBe(true);
  });

  it("recusa arquivo de votos ou de bens com cabeçalho diferente", () => {
    expect(() => new TseVotesAggregator(new Set()).header('"SQ_CANDIDATO";"QT_VOTOS"')).toThrow(
      TseHeaderError,
    );
    expect(() => new TseAssetsAggregator(new Set()).header('"SQ_CANDIDATO"')).toThrow(
      TseHeaderError,
    );
  });
});

describe("fotos de candidatura do TSE", () => {
  it("liga o arquivo ao candidato pelo número sequencial, com qualquer prefixo ou sufixo", async () => {
    const { matchTsePhotoFiles } = await import("../src/tse");
    const found = matchTsePhotoFiles(
      [
        "/fotos/FRS210001111111_div.jpg",
        "/fotos/sub/210002222222.JPEG",
        "/fotos/FRS2100011111119_div.jpg", // outro candidato: o número só coincide em parte
        "/fotos/FRS210003333333_div.txt", // não é imagem
        "/fotos/b/FRS210001111111_div.png", // repetida: fica a primeira em ordem alfabética
      ],
      ["210001111111", "210002222222", "210003333333", "210004444444"],
    );
    expect(Object.fromEntries(found)).toEqual({
      "210001111111": "/fotos/FRS210001111111_div.jpg",
      "210002222222": "/fotos/sub/210002222222.JPEG",
    });
  });
});
