import { describe, expect, it } from "vitest";
import {
  CESPRO_TYPES,
  CesproFormatError,
  cesproLegislacaoCollector,
  getCollector,
  parseCesproPagination,
  parseCesproTitle,
  toCesproNorm,
} from "../src";

// Itens no formato da resposta conferida no navegador em 03/12/2026 (ementas e números fictícios).
const lei = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  ds_title: title,
  ds_resumo: "INSTITUI O DIA MUNICIPAL DE TESTE.",
  ds_status: "EM VIGOR",
  ds_status_link: `/visualizarDiploma.php?cdMunicipio=7545&cdDiploma=${id}&NroLei=1&Word=&Word2=`,
  ds_status_link_title: "",
  ds_link: `/visualizarDiploma.php?cdMunicipio=7545&cdDiploma=${id}&NroLei=1&Word=&Word2=`,
  ...extra,
});

const page = (items: unknown[], total: number, pages: number) => ({
  dados_paginacao_resultado_new: `Encontrado(s)<b><font size=18> ${total}</b></font> Diploma(s) Legais em <font size=18>${pages}</font> página(s).`,
  dados_legislacao_resultado_pesquisa_json: items.length
    ? Object.fromEntries(items.map((it, i) => [String(i + 1), it]))
    : "",
});

function mock(handler: (url: URL, body: unknown) => Response | Promise<Response>) {
  const calls: { url: URL; init?: RequestInit }[] = [];
  const fetch = async (u: string, init?: RequestInit) => {
    const url = new URL(u);
    calls.push({ url, init });
    return handler(url, init?.body ? JSON.parse(String(init.body)) : null);
  };
  return { fetch, calls };
}

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const robots = (text: string, type = "text/plain") =>
  new Response(text, { status: 200, headers: { "content-type": type } });

describe("títulos do Portal de Legislação", () => {
  it("lê número, data e ano", () => {
    expect(parseCesproTitle("LEI MUNICIPAL Nº 4.271, DE 17/12/2020")).toEqual({
      numberText: "4.271",
      number: 4271,
      year: 2020,
      date: "2020-12-17",
    });
    expect(parseCesproTitle("LEI COMPLEMENTAR Nº 004, DE 27/06/2022")).toMatchObject({
      numberText: "004",
      number: 4,
      date: "2022-06-27",
    });
    expect(parseCesproTitle("DECRETO MUNICIPAL Nº 24.790/2026")).toEqual({
      numberText: "24.790",
      number: 24790,
      year: 2026,
      date: null,
    });
  });
  it("não inventa data inválida nem número ausente", () => {
    expect(parseCesproTitle("LEI MUNICIPAL Nº 10, DE 31/02/2020")).toMatchObject({
      date: null,
      year: null,
    });
    expect(parseCesproTitle("LEI MUNICIPAL SEM NÚMERO")).toBeNull();
  });
  it("lê a paginação", () => {
    expect(
      parseCesproPagination(
        "Encontrado(s)<b><font size=18> 6573</b></font> Diploma(s) Legais em <font size=18>132</font> página(s).",
      ),
    ).toEqual({ total: 6573, pages: 132 });
    expect(parseCesproPagination("")).toBeNull();
  });
});

describe("conversão dos itens", () => {
  const leis = CESPRO_TYPES.find((t) => t.cdTipo === 23490)!;
  const decretos = CESPRO_TYPES.find((t) => t.cdTipo === 23500)!;
  const portal = "https://gravatai.cespro.com.br";
  it("guarda situação e detalhe publicados pela fonte", () => {
    const n = toCesproNorm(
      lei("20204271", "LEI MUNICIPAL Nº 4.271, DE 17/12/2020", {
        ds_status: "REVOGADA",
        ds_status_link: ["visualizarDiploma.php?cdMunicipio=7545&cdDiploma=20214416#a12#"],
        ds_status_link_title: "Revogada pela Lei Municipal nº 4.416, de 17.12.2021",
      }),
      leis,
      portal,
      "7545",
    );
    expect(n).toMatchObject({
      kind: "Lei Ordinária",
      group: "law",
      number: 4271,
      year: 2020,
      date: "2020-12-17",
      status: "REVOGADA",
      statusNote: "Revogada pela Lei Municipal nº 4.416, de 17.12.2021",
      url: "https://gravatai.cespro.com.br/visualizarDiploma.php?cdMunicipio=7545&cdDiploma=20204271",
    });
  });
  it("recusa item de outro tipo", () => {
    expect(
      typeof toCesproNorm(lei("1", "DECRETO MUNICIPAL Nº 1, DE 01/01/2020"), leis, portal, "7545"),
    ).toBe("string");
  });
  it("aceita norma sem ementa na fonte e limpa a marcação", () => {
    expect(
      toCesproNorm(
        lei("201614682", "DECRETO MUNICIPAL Nº 14.682, DE 11/10/2016", { ds_resumo: null }),
        decretos,
        portal,
        "7545",
      ),
    ).toMatchObject({ summary: "", numberText: "14.682" });
    expect(
      toCesproNorm(
        lei("19971160", "LEI MUNICIPAL Nº 1.160, DE 31/10/1997", {
          ds_resumo:
            'MODIFICA A <a href="visualizarDiploma.php?cdDiploma=19961054">LEI 1.054/96</a>, DE 16.8.96, QUE INSTITUI O\r\nCONSELHO &quot;X&quot;.',
        }),
        leis,
        portal,
        "7545",
      ),
    ).toMatchObject({
      summary: 'MODIFICA A LEI 1.054/96, DE 16.8.96, QUE INSTITUI O CONSELHO "X".',
    });
  });
});

describe("coletor cespro.legislacao", () => {
  const now = () => new Date("2026-12-03T15:00:00-03:00");

  it("está registrado", () => {
    expect(getCollector("cespro.legislacao")).toBe(cesproLegislacaoCollector);
  });

  it("coleta completa: todas as páginas de cada tipo, com POST e município no corpo", async () => {
    const { fetch, calls } = mock((url, body) => {
      if (url.pathname === "/robots.txt") {
        return url.host === "cespro.com.br"
          ? robots("User-agent: *\nDisallow: /cgi-bin/\nDisallow: /wusage\n")
          : robots("", "text/html; charset=UTF-8");
      }
      expect(body).toEqual({ ID: 7545, lmdp: 0 });
      const tipo = url.searchParams.get("cdTipo");
      const n = Number(url.searchParams.get("nPage"));
      if (tipo === "23490") {
        return json(
          page(
            n === 1
              ? [lei("20265152", "LEI MUNICIPAL Nº 5.152, DE 30/11/2026")]
              : [lei("20204271", "LEI MUNICIPAL Nº 4.271, DE 17/12/2020")],
            2,
            2,
          ),
        );
      }
      if (tipo === "23500") {
        return json(
          page(
            [
              lei("202624790", "DECRETO MUNICIPAL Nº 24.790/2026", {
                ds_resumo: "EXONERA CHEFE DE DIVISÃO.",
              }),
            ],
            1,
            1,
          ),
        );
      }
      return json(page([], 0, 0));
    });
    const r = await cesproLegislacaoCollector.run({ fetch, now });
    expect(r.records.map((x) => x.externalId)).toEqual([
      "cespro:7545:20265152",
      "cespro:7545:20204271",
      "cespro:7545:202624790",
    ]);
    const api = calls.filter((c) => c.url.pathname === "/_data/api.php");
    expect(api.every((c) => c.init?.method === "POST")).toBe(true);
    expect(api[0]!.url.searchParams.get("operacao")).toBe("content-pesquisa");
    expect(api[0]!.url.searchParams.get("AnoFinal")).toBe("2026");
    expect(JSON.parse(r.nextCursor!)).toEqual({ fullAt: "2026-12-03" });
    const dec = r.records[2]!.data;
    expect(dec).toMatchObject({ group: "decree", numberText: "24.790", year: 2026, date: null });
  });

  it("coleta diária lê só as primeiras páginas", async () => {
    const { fetch, calls } = mock((url) => {
      if (url.pathname === "/robots.txt") return new Response("", { status: 404 });
      return json(page([lei("20265152", "LEI MUNICIPAL Nº 5.152, DE 30/11/2026")], 500, 10));
    });
    const r = await cesproLegislacaoCollector.run({
      fetch,
      now,
      cursor: JSON.stringify({ fullAt: "2026-12-01" }),
    });
    const api = calls.filter((c) => c.url.pathname === "/_data/api.php");
    expect(api.length).toBe(CESPRO_TYPES.reduce((s, t) => s + t.dailyPages, 0));
    expect(JSON.parse(r.nextCursor!)).toEqual({ fullAt: "2026-12-01" });
  });

  it("simulação lê só a primeira página de cada tipo", async () => {
    const { fetch, calls } = mock((url) => {
      if (url.pathname === "/robots.txt") return new Response("", { status: 404 });
      return json(page([lei("20265152", "LEI MUNICIPAL Nº 5.152, DE 30/11/2026")], 500, 10));
    });
    const r = await cesproLegislacaoCollector.run({ fetch, now, dryRun: true });
    expect(calls.filter((c) => c.url.pathname === "/_data/api.php")).toHaveLength(
      CESPRO_TYPES.length,
    );
    expect(JSON.parse(r.nextCursor!)).toEqual({});
  });

  it("respeita o robots.txt", async () => {
    const { fetch } = mock(() => robots("User-agent: *\nDisallow: /_data/\n"));
    await expect(cesproLegislacaoCollector.run({ fetch, now })).rejects.toThrow(/robots\.txt/);
  });

  it("falha clara quando a resposta muda de formato", async () => {
    const { fetch } = mock((url) =>
      url.pathname === "/robots.txt" ? new Response("", { status: 404 }) : json({ outra: 1 }),
    );
    await expect(cesproLegislacaoCollector.run({ fetch, now })).rejects.toBeInstanceOf(
      CesproFormatError,
    );
  });

  it("página que não responde vira aviso e a coleta completa não é marcada como feita", async () => {
    const { fetch } = mock((url) => {
      if (url.pathname === "/robots.txt") return new Response("", { status: 404 });
      if (url.searchParams.get("cdTipo") === "23500") return new Response("erro", { status: 503 });
      return json(page([], 0, 0));
    });
    const r = await cesproLegislacaoCollector.run({ fetch, now });
    expect(r.warnings?.some((w) => w.includes("Decreto") && w.includes("503"))).toBe(true);
    expect(JSON.parse(r.nextCursor!)).toEqual({});
  });
});
