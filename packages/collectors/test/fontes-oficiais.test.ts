import { describe, expect, it } from "vitest";
import {
  collectionRange,
  dateWindows,
  fetchOrdsAll,
  maskCpf,
  modalityFromPncp,
  parseDay,
  pncpContratacoesCollector,
  pncpContratosCollector,
  readPncpConfig,
  collectPncpWindows,
  collectPncpPrioritized,
  PncpHttpError,
  pncpPageSize,
  siconfiComparisonCollector,
  siconfiDcaCollector,
  siconfiRgfCollector,
  siconfiRreoCollector,
  SiconfiFormatError,
} from "../src";

// Respostas no formato descrito nos manuais (PNCP seção 4.2/6.3/6.6; SICONFI items/hasMore/offset/limit).
// Os valores são fictícios: servem só para testar o código.
const IBGE = "4309209";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch(handler: (url: URL) => Response) {
  const calls: URL[] = [];
  const fetch = async (u: string) => {
    const url = new URL(u);
    calls.push(url);
    return handler(url);
  };
  return { fetch, calls };
}

const contratacao = (n: string, ibge = IBGE) => ({
  numeroControlePNCP: n,
  numeroCompra: "12",
  anoCompra: 2026,
  processo: "100/2026",
  modalidadeId: 6,
  modalidadeNome: "Pregão - Eletrônico",
  situacaoCompraNome: "Divulgada no PNCP",
  objetoCompra: "Aquisição fictícia de material de teste",
  valorTotalEstimado: 1000.5,
  dataPublicacaoPncp: "2026-03-10T10:00:00",
  orgaoEntidade: { cnpj: "00000000000191", razaosocial: "MUNICIPIO FICTICIO" },
  unidadeOrgao: { codigoIbge: Number(ibge), municipioNome: "Gravataí", ufSigla: "RS" },
  linkSistemaOrigem: "https://example.org/edital/12",
});

describe("utilitários do PNCP", () => {
  it("mapeia as 13 modalidades da seção 5.2", () => {
    expect(modalityFromPncp(6)).toBe("PREGAO");
    expect(modalityFromPncp(7)).toBe("PREGAO");
    expect(modalityFromPncp(4)).toBe("CONCORRENCIA");
    expect(modalityFromPncp(8)).toBe("DISPENSA");
    expect(modalityFromPncp(9)).toBe("INEXIGIBILIDADE");
    expect(modalityFromPncp(13)).toBe("LEILAO");
    expect(modalityFromPncp(10)).toBe("OTHER");
    expect(modalityFromPncp(undefined)).toBe("OTHER");
  });

  it("mascara CPF e mantém CNPJ", () => {
    expect(maskCpf("123.456.789-01")).toBe("***.456.789-**");
    expect(maskCpf("12345678901")).toBe("***.456.789-**");
    expect(maskCpf("00000000000191")).toBe("00000000000191");
    expect(maskCpf(null)).toBeNull();
  });

  it("divide períodos em janelas inclusivas", () => {
    const w = dateWindows(parseDay("2026-01-01"), parseDay("2026-03-01"), 30);
    expect(w.map(([a, b]) => [a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)])).toEqual(
      [
        ["2026-01-01", "2026-01-30"],
        ["2026-01-31", "2026-03-01"],
      ],
    );
  });

  it("recomeça do cursor com sobreposição para captar retificações", () => {
    const cfg = readPncpConfig({ ibgeCode: IBGE, overlapDays: 15 });
    const r = collectionRange(cfg, "2026-03-31", new Date("2026-04-02T12:00:00Z"));
    expect(r.start.toISOString().slice(0, 10)).toBe("2026-03-16");
    expect(r.end.toISOString().slice(0, 10)).toBe("2026-04-02");
  });

  it("respeita o limite de tamanhoPagina de cada endpoint (especificação oficial)", () => {
    expect(pncpPageSize("/v1/contratacoes/publicacao")).toBe(50);
    expect(pncpPageSize("/v1/contratacoes/publicacao", 500)).toBe(50);
    expect(pncpPageSize("/v1/contratacoes/publicacao", 3)).toBe(10);
    expect(pncpPageSize("/v1/contratos")).toBe(500);
    expect(pncpPageSize("/v1/contratos", 100)).toBe(100);
  });

  it("recusa configuração sem código IBGE", () => {
    expect(() => readPncpConfig({})).toThrow(/ibgeCode/);
  });
});

describe("coletor pncp.contratacoes", () => {
  it("consulta cada modalidade, pagina, trata 204 e descarta outro município", async () => {
    const { fetch, calls } = mockFetch((url) => {
      const mod = url.searchParams.get("codigoModalidadeContratacao");
      const pagina = Number(url.searchParams.get("pagina"));
      if (mod === "6" && pagina === 1)
        return json({
          data: [contratacao("A-1"), contratacao("X-9", "4314902")],
          totalPaginas: 2,
          numeroPagina: 1,
          paginasRestantes: 1,
          empty: false,
        });
      if (mod === "6" && pagina === 2)
        return json({ data: [contratacao("A-2")], totalPaginas: 2, paginasRestantes: 0 });
      return new Response(null, { status: 204 });
    });
    const r = await pncpContratacoesCollector.run({
      fetch,
      config: { ibgeCode: IBGE, startDate: "2026-03-01", modalidades: [6, 8] },
      now: () => new Date("2026-03-20T12:00:00Z"),
    });
    expect(r.records.map((x) => x.externalId)).toEqual(["contratacao:A-1", "contratacao:A-2"]);
    expect(r.records[0]!.url).toBe("https://example.org/edital/12");
    expect(r.nextCursor).toBe("2026-03-20");
    const first = calls[0]!;
    expect(first.origin + first.pathname).toBe(
      "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao",
    );
    expect(first.searchParams.get("dataInicial")).toBe("20260301");
    // A especificação oficial limita este endpoint a 50 por página (500 dava HTTP 400).
    expect(first.searchParams.get("tamanhoPagina")).toBe("50");
    expect(first.searchParams.get("dataFinal")).toBe("20260320");
    expect(first.searchParams.get("codigoMunicipioIbge")).toBe(IBGE);
    expect(calls).toHaveLength(3); // modalidade 6 (2 páginas) + modalidade 8 (204)
  });

  it("falha com mensagem clara em erro HTTP", async () => {
    const { fetch } = mockFetch(() => json({ message: "erro" }, 422));
    await expect(
      pncpContratacoesCollector.run({
        fetch,
        config: { ibgeCode: IBGE, startDate: "2026-03-01", modalidades: [6] },
        now: () => new Date("2026-03-02T12:00:00Z"),
      }),
    ).rejects.toThrow(/HTTP 422/);
  });
});

describe("PNCP lento ou instável", () => {
  const ok = (n: string) => json({ data: [contratacao(n)], totalPaginas: 1, paginasRestantes: 0 });
  const run = (fetch: (u: string) => Promise<Response>, extra: Record<string, unknown> = {}) => {
    const waits: number[] = [];
    const p = pncpContratacoesCollector.run({
      fetch,
      config: { ibgeCode: IBGE, startDate: "2026-03-01", modalidades: [6], ...extra },
      now: () => new Date("2026-03-02T12:00:00Z"),
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    return { p, waits };
  };

  it("usa tempo limite de 90 s por requisição", () => {
    expect(pncpContratacoesCollector.requestTimeoutMs).toBe(90_000);
    expect(pncpContratosCollector.requestTimeoutMs).toBe(90_000);
  });

  it("repete com espera crescente após tempo limite, conexão fechada e 503", async () => {
    let n = 0;
    const { p, waits } = run(async () => {
      n++;
      if (n === 1) throw new DOMException("This operation was aborted", "AbortError");
      if (n === 2) throw new TypeError("terminated");
      if (n === 3) return new Response("indisponível", { status: 503 });
      return ok("A-1");
    });
    const r = await p;
    expect(r.records.map((x) => x.externalId)).toEqual(["contratacao:A-1"]);
    expect(waits).toEqual([5_000, 20_000, 60_000]);
    expect(r.warnings).toBeUndefined();
  });

  it("repete quando a conexão cai no meio do corpo da resposta", async () => {
    let n = 0;
    const { p, waits } = run(async () => {
      n++;
      if (n === 1) return new Response("{ cortado", { status: 200 });
      return ok("A-1");
    });
    expect((await p).records).toHaveLength(1);
    expect(waits).toEqual([5_000]);
  });

  it("desiste após a última tentativa e não repete erro definitivo (400)", async () => {
    let n = 0;
    const a = run(async () => {
      n++;
      throw new DOMException("This operation was aborted", "AbortError");
    });
    await expect(a.p).rejects.toThrow(/aborted/);
    expect(n).toBe(4);

    let m = 0;
    const b = run(async () => {
      m++;
      return new Response("parâmetro inválido", { status: 400 });
    });
    await expect(b.p).rejects.toThrow(/HTTP 400/);
    expect(m).toBe(1);
    expect(b.waits).toEqual([]);
  });

  it("janela que continua falhando é pulada: segue com as outras e retoma dela depois", async () => {
    const cfg = { startDate: "2026-01-01", windowDays: 10, overlapDays: 15 };
    const first = run(async (u) => {
      const ini = new URL(u).searchParams.get("dataInicial");
      if (ini === "20260121") return new Response("indisponível", { status: 503 });
      return ok(`W-${ini}`);
    }, cfg);
    const r = await first.p;
    expect(r.records.map((x) => x.externalId)).toEqual([
      "contratacao:W-20260101",
      "contratacao:W-20260111",
      "contratacao:W-20260131",
      "contratacao:W-20260210",
      "contratacao:W-20260220",
      "contratacao:W-20260302",
    ]);
    expect(first.waits).toEqual([5_000, 20_000, 60_000]);
    expect(r.warnings?.[0]).toMatch(
      /Coleta parcial do PNCP: 1 janela\(s\) sem resposta pulada\(s\): 2026-01-21 a 2026-01-30\..*HTTP 503.*retoma em 2026-01-21/,
    );
    // Cursor compensado pela sobreposição: a próxima execução recomeça em 20/01.
    expect(r.nextCursor).toBe("2026-02-04");
    const range = collectionRange(
      readPncpConfig({ ibgeCode: IBGE, ...cfg }),
      r.nextCursor,
      new Date("2026-03-02T12:00:00Z"),
    );
    expect(range.start.toISOString().slice(0, 10)).toBe("2026-01-20");
  });

  it("primeira janela falha e as seguintes respondem: resultado parcial, não erro", async () => {
    const { p } = run(
      async (u) => {
        const ini = new URL(u).searchParams.get("dataInicial");
        if (ini === "20260101") throw new TypeError("terminated");
        return ok(`W-${ini}`);
      },
      { startDate: "2026-01-01", windowDays: 30 },
    );
    const r = await p;
    expect(r.records.map((x) => x.externalId)).toEqual([
      "contratacao:W-20260131",
      "contratacao:W-20260302",
    ]);
    expect(r.warnings?.[0]).toMatch(/pulada\(s\): 2026-01-01 a 2026-01-30/);
    expect(r.nextCursor).toBe("2026-01-15"); // 31/12 + sobreposição padrão
  });

  it("três janelas seguidas sem resposta: para e guarda o que já veio", async () => {
    const calls: string[] = [];
    const r = await collectPncpWindows(
      readPncpConfig({ ibgeCode: IBGE, windowDays: 10 }),
      { start: new Date("2026-01-01T00:00:00Z"), end: new Date("2026-03-02T00:00:00Z") },
      async (a) => {
        calls.push(a.toISOString().slice(0, 10));
        if (calls.length > 1) throw new TypeError("terminated");
        return [];
      },
    );
    expect(calls).toEqual(["2026-01-01", "2026-01-11", "2026-01-21", "2026-01-31"]);
    expect(r.warnings?.[0]).toMatch(/3 janelas seguidas sem resposta.*retoma em 2026-01-11/);
    expect(r.nextCursor).toBe("2026-01-25"); // 10/01 + sobreposição padrão
  });

  it("erro definitivo (400) no meio não é pulado: para e avisa", async () => {
    const calls: string[] = [];
    const r = await collectPncpWindows(
      readPncpConfig({ ibgeCode: IBGE, windowDays: 10 }),
      { start: new Date("2026-01-01T00:00:00Z"), end: new Date("2026-03-02T00:00:00Z") },
      async (a) => {
        calls.push(a.toISOString().slice(0, 10));
        if (calls.length === 2) throw new PncpHttpError(400, "https://pncp.gov.br/x", "inválido");
        return [];
      },
    );
    expect(calls).toEqual(["2026-01-01", "2026-01-11"]);
    expect(r.warnings?.[0]).toMatch(/recusou a consulta.*HTTP 400/);
  });

  it("nenhuma janela responde: continua sendo erro", async () => {
    const { p } = run(
      async () => {
        throw new TypeError("terminated");
      },
      { startDate: "2026-01-01", windowDays: 10 },
    );
    await expect(p).rejects.toThrow(/terminated/);
  });

  it("para na duração máxima e continua na próxima execução", async () => {
    let t = 0;
    const cfg = readPncpConfig({ ibgeCode: IBGE, windowDays: 10, maxRunMinutes: 30 });
    const calls: string[] = [];
    const r = await collectPncpWindows(
      cfg,
      { start: new Date("2026-01-01T00:00:00Z"), end: new Date("2026-03-02T00:00:00Z") },
      async (a) => {
        calls.push(a.toISOString().slice(0, 10));
        t += 20 * 60_000; // cada janela "leva" 20 minutos
        return [];
      },
      () => t,
    );
    expect(calls).toEqual(["2026-01-01", "2026-01-11"]);
    expect(r.warnings?.[0]).toMatch(/duração máxima de 30 min/);
  });
});

describe("coletor pncp.contratos", () => {
  it("exige CNPJs conhecidos", async () => {
    await expect(
      pncpContratosCollector.run({ fetch: async () => json({}), config: { ibgeCode: IBGE } }),
    ).rejects.toThrow(/Nenhum CNPJ/);
  });

  it("usa CNPJs fixos (cnpjsBase) somados aos descobertos, sem repetir", async () => {
    const { fetch, calls } = mockFetch(() => new Response(null, { status: 204 }));
    await pncpContratosCollector.run({
      fetch,
      config: {
        ibgeCode: IBGE,
        startDate: "2026-03-01",
        cnpjsBase: ["00.000.000/0001-91"],
        cnpjs: ["00000000000191", "00000000000272"],
      },
      now: () => new Date("2026-03-05T12:00:00Z"),
    });
    expect(calls.map((c) => c.searchParams.get("cnpjOrgao"))).toEqual([
      "00000000000191",
      "00000000000272",
    ]);
  });

  it("consulta por CNPJ do órgão e mascara CPF do fornecedor", async () => {
    const { fetch, calls } = mockFetch(() =>
      json({
        data: [
          {
            numeroControlePNCP: "C-1",
            numeroControlePNCPCompra: "A-1",
            numeroContratoEmpenho: "55/2026",
            objetoContrato: "Serviço fictício",
            tipoPessoa: "PF",
            niFornecedor: "12345678901",
            nomeRazaoSocialFornecedor: "PESSOA FICTICIA",
            valorGlobal: 500,
            unidadeOrgao: { codigoIbge: Number(IBGE) },
          },
        ],
        totalPaginas: 1,
        paginasRestantes: 0,
      }),
    );
    const r = await pncpContratosCollector.run({
      fetch,
      config: { ibgeCode: IBGE, startDate: "2026-03-01", cnpjs: ["00.000.000/0001-91"] },
      now: () => new Date("2026-03-05T12:00:00Z"),
    });
    expect(calls[0]!.pathname).toBe("/api/consulta/v1/contratos");
    expect(calls[0]!.searchParams.get("cnpjOrgao")).toBe("00000000000191");
    expect(calls[0]!.searchParams.get("tamanhoPagina")).toBe("500");
    expect(r.records[0]!.externalId).toBe("contrato:C-1");
    expect(r.records[0]!.data.niFornecedor).toBe("***.456.789-**");
    expect(JSON.stringify(r.records)).not.toContain("12345678901");
  });
});

describe("SICONFI", () => {
  const row = (periodo: number, valor: number) => ({
    exercicio: 2026,
    periodo,
    cod_ibge: Number(IBGE),
    anexo: "RREO-Anexo 01",
    coluna: "COLUNA FICTÍCIA",
    conta: "CONTA FICTÍCIA",
    valor,
  });

  it("pagina com offset + limit enquanto hasMore", async () => {
    const { fetch, calls } = mockFetch((url) =>
      url.searchParams.get("offset") === "2"
        ? json({ items: [{ a: 3 }], hasMore: false, offset: 2, limit: 2 })
        : json({ items: [{ a: 1 }, { a: 2 }], hasMore: true, offset: 0, limit: 2 }),
    );
    const r = await fetchOrdsAll({ fetch }, "https://x.test/rreo", { a: 1 });
    expect(r.items).toHaveLength(3);
    expect(calls[1]!.searchParams.get("offset")).toBe("2");
    expect(calls[1]!.searchParams.get("a")).toBe("1");
  });

  it("coleta os bimestres já vencidos e pula os não entregues", async () => {
    const { fetch, calls } = mockFetch((url) => {
      const p = Number(url.searchParams.get("nr_periodo"));
      return json({ items: p === 1 ? [row(1, 10), row(1, 20)] : [], hasMore: false });
    });
    const r = await siconfiRreoCollector.run({
      fetch,
      config: { ibgeCode: IBGE, exercicios: [2026] },
      now: () => new Date("2026-05-15T12:00:00Z"),
    });
    expect(calls).toHaveLength(6); // bimestres 1 a 3 de 2026, Anexos 01 e 02
    expect(calls.slice(0, 2).map((c) => c.searchParams.get("no_anexo"))).toEqual([
      "RREO-Anexo 01",
      "RREO-Anexo 02",
    ]);
    expect(calls[0]!.origin + calls[0]!.pathname).toBe(
      "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo",
    );
    expect(calls[0]!.searchParams.get("id_ente")).toBe(IBGE);
    expect(calls[0]!.searchParams.get("co_tipo_demonstrativo")).toBe("RREO");
    expect(r.records.map((x) => x.externalId)).toEqual([
      "rreo:2026:1:RREO-Anexo 01",
      "rreo:2026:1:RREO-Anexo 02",
    ]);
    expect(r.records[0]!.data.rows).toHaveLength(2);
  });

  it("recusa resposta fora do formato esperado", async () => {
    const { fetch } = mockFetch(() => json({ rows: [] }));
    await expect(
      siconfiRreoCollector.run({
        fetch,
        config: { ibgeCode: IBGE, exercicios: [2025] },
        now: () => new Date("2026-05-15T12:00:00Z"),
      }),
    ).rejects.toBeInstanceOf(SiconfiFormatError);
  });
});

describe("SICONFI RGF", () => {
  const row = (periodo: number) => ({
    exercicio: 2026,
    periodo,
    periodicidade: "Q",
    cod_ibge: Number(IBGE),
    co_poder: "E",
    anexo: "RGF-Anexo 02",
    rotulo: "Padrão",
    coluna: "SALDO DO EXERCÍCIO ANTERIOR",
    cod_conta: "DividaConsolidada",
    conta: "DÍVIDA CONSOLIDADA - DC (I)",
    valor: 744000537.06,
  });

  it("pede o RGF da Prefeitura e da Câmara por quadrimestre encerrado", async () => {
    const { fetch, calls } = mockFetch((url) => {
      const p = url.searchParams;
      if (p.get("co_poder") === "E" && p.get("no_anexo") === "RGF-Anexo 02") {
        return json({ items: [row(Number(p.get("nr_periodo")))], hasMore: false });
      }
      if (p.get("co_poder") === "L" && p.get("nr_periodo") === "1") {
        return json({
          items: [{ ...row(1), co_poder: "L", anexo: "RGF-Anexo 01", coluna: "<MR>" }],
          hasMore: false,
        });
      }
      return json({ items: [], hasMore: false });
    });
    const r = await siconfiRgfCollector.run({
      fetch,
      config: { ibgeCode: IBGE, exercicios: [2026] },
      now: () => new Date("2026-09-15T12:00:00Z"),
    });
    // Em setembro só os quadrimestres 1 e 2 terminaram. Prefeitura: anexos 01 e 02; Câmara: só o 01.
    expect(calls).toHaveLength(6);
    const q = calls[0]!.searchParams;
    expect(calls[0]!.origin + calls[0]!.pathname).toBe(
      "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rgf",
    );
    expect(Object.fromEntries(q)).toMatchObject({
      an_exercicio: "2026",
      in_periodicidade: "Q",
      nr_periodo: "1",
      co_tipo_demonstrativo: "RGF",
      no_anexo: "RGF-Anexo 01",
      co_esfera: "M",
      co_poder: "E",
      id_ente: IBGE,
    });
    expect(
      calls.map((c) => `${c.searchParams.get("co_poder")}${c.searchParams.get("no_anexo")}`),
    ).toEqual([
      "ERGF-Anexo 01",
      "ERGF-Anexo 02",
      "LRGF-Anexo 01",
      "ERGF-Anexo 01",
      "ERGF-Anexo 02",
      "LRGF-Anexo 01",
    ]);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "rgf:2026:1:RGF-Anexo 02",
      "rgf-camara:2026:1:RGF-Anexo 01",
      "rgf:2026:2:RGF-Anexo 02",
    ]);
    expect(r.records[1]!.data.poder).toBe("L");
    expect(r.records[1]!.title).toContain("Câmara");
  });

  it("só a Prefeitura quando configurado", async () => {
    const { fetch, calls } = mockFetch(() => json({ items: [], hasMore: false }));
    await siconfiRgfCollector.run({
      fetch,
      config: { ibgeCode: IBGE, exercicios: [2025], poderes: ["E"] },
      now: () => new Date("2026-03-01T12:00:00Z"),
    });
    expect(calls.every((c) => c.searchParams.get("co_poder") === "E")).toBe(true);
    expect(calls).toHaveLength(6);
  });

  it("semestral quando configurado e recusa outro ente", async () => {
    const { fetch, calls } = mockFetch(() => json({ items: [], hasMore: false }));
    await siconfiRgfCollector.run({
      fetch,
      config: { ibgeCode: IBGE, exercicios: [2025], periodicidade: "S", anexos: ["RGF-Anexo 01"] },
      now: () => new Date("2026-03-01T12:00:00Z"),
    });
    expect(calls.map((c) => c.searchParams.get("nr_periodo"))).toEqual(["1", "1", "2", "2"]);
    expect(calls[0]!.searchParams.get("in_periodicidade")).toBe("S");
    const other = mockFetch(() =>
      json({ items: [{ ...row(1), cod_ibge: 4300000 }], hasMore: false }),
    );
    await expect(
      siconfiRgfCollector.run({
        fetch: other.fetch,
        config: { ibgeCode: IBGE, exercicios: [2025] },
        now: () => new Date("2026-03-01T12:00:00Z"),
      }),
    ).rejects.toBeInstanceOf(SiconfiFormatError);
  });
});

describe("SICONFI comparativo", () => {
  it("busca o fechamento do ano anterior de cada cidade e tenta o RGF semestral", async () => {
    const row = (ibge: string, anexo: string) => ({
      exercicio: 2025,
      periodo: 6,
      cod_ibge: Number(ibge),
      populacao: 1000,
      anexo,
      rotulo: "Padrão",
      coluna: "Até o Bimestre (c)",
      cod_conta: "ReceitasExcetoIntraOrcamentarias",
      conta: "RECEITAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)",
      valor: 10,
    });
    const { fetch, calls } = mockFetch((url) => {
      const ente = url.searchParams.get("id_ente")!;
      const anexo = url.searchParams.get("no_anexo")!;
      // A cidade pequena só entrega o RGF semestral.
      if (
        url.pathname.endsWith("/rgf") &&
        ente === "4314803" &&
        url.searchParams.get("in_periodicidade") === "Q"
      )
        return json({ items: [], hasMore: false });
      return json({ items: [row(ente, anexo)], hasMore: false });
    });
    const r = await siconfiComparisonCollector.run({
      fetch,
      config: {
        entes: [
          { ibge: "4309209", nome: "Gravataí" },
          { ibge: "4314803", nome: "Portão" },
        ],
      },
      now: () => new Date("2026-12-03T12:00:00Z"),
    });
    expect(calls.every((c) => c.searchParams.get("an_exercicio") === "2025")).toBe(true);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "cmp:4309209:2025:RREO-Anexo 01",
      "cmp:4309209:2025:RREO-Anexo 02",
      "cmp:4309209:2025:RGF-Anexo 02",
      "cmp:4314803:2025:RREO-Anexo 01",
      "cmp:4314803:2025:RREO-Anexo 02",
      "cmp:4314803:2025:RGF-Anexo 02",
    ]);
    expect(r.records[5]!.data).toMatchObject({ nome: "Portão", periodicidade: "S", periodo: 2 });
    expect(r.records[2]!.data).toMatchObject({ periodicidade: "Q", periodo: 3 });
  });

  it("recusa ente inválido na configuração", async () => {
    const { fetch } = mockFetch(() => json({ items: [], hasMore: false }));
    await expect(
      siconfiComparisonCollector.run({ fetch, config: { entes: [{ ibge: "123", nome: "X" }] } }),
    ).rejects.toThrow(/ente inválido/);
  });
});

describe("SICONFI DCA", () => {
  it("busca os 5 últimos anos encerrados e ignora os ainda não entregues", async () => {
    const row = (ano: number) => ({
      exercicio: ano,
      cod_ibge: 4309209,
      populacao: 280000,
      anexo: "DCA-Anexo I-C",
      rotulo: "Padrão",
      coluna: "Receitas Brutas Realizadas",
      cod_conta: "RO1.1.1.4.51.1.0",
      conta: "1.1.1.4.51.1.0 - Imposto sobre Serviços de Qualquer Natureza - ISSQN",
      valor: 10,
    });
    const { fetch, calls } = mockFetch((url) => {
      const ano = Number(url.searchParams.get("an_exercicio"));
      return json({ items: ano === 2025 ? [] : [row(ano)], hasMore: false });
    });
    const r = await siconfiDcaCollector.run({
      fetch,
      config: { ibgeCode: "4309209" },
      now: () => new Date("2026-03-01T12:00:00Z"),
    });
    expect(calls.map((c) => c.pathname.endsWith("/dca"))).toEqual([true, true, true, true, true]);
    expect(calls.map((c) => c.searchParams.get("an_exercicio"))).toEqual([
      "2021",
      "2022",
      "2023",
      "2024",
      "2025",
    ]);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "dca:2021:DCA-Anexo I-C",
      "dca:2022:DCA-Anexo I-C",
      "dca:2023:DCA-Anexo I-C",
      "dca:2024:DCA-Anexo I-C",
    ]);
  });

  it("recusa linha de outro ente ou sem campos", async () => {
    const other = mockFetch(() =>
      json({
        items: [{ exercicio: 2024, cod_ibge: 1, anexo: "x", coluna: "c", conta: "c" }],
        hasMore: false,
      }),
    );
    await expect(
      siconfiDcaCollector.run({
        fetch: other.fetch,
        config: { ibgeCode: "4309209", exercicios: [2024] },
      }),
    ).rejects.toBeInstanceOf(SiconfiFormatError);
  });
});

describe("PNCP: dias recentes primeiro quando o histórico está atrasado", () => {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const range = { start: new Date("2025-01-01T00:00:00Z"), end: new Date("2026-12-04T00:00:00Z") };

  it("coleta os últimos 45 dias antes do histórico e o cursor segue o histórico", async () => {
    let t = 0;
    const calls: string[] = [];
    const r = await collectPncpPrioritized(
      readPncpConfig({ ibgeCode: IBGE, maxRunMinutes: 30 }),
      range,
      async (a) => {
        calls.push(day(a));
        t += 10 * 60_000;
        return [{ externalId: `w:${day(a)}`, url: "https://pncp.gov.br/x", data: {} }];
      },
      () => t,
    );
    // 45 dias = 2 janelas recentes (20/10 a 18/11, 19/11 a 04/12); depois 1 janela do histórico.
    expect(calls).toEqual(["2026-10-21", "2026-11-20", "2025-01-01"]);
    expect(r.records).toHaveLength(3);
    expect(r.warnings?.join(" ")).toMatch(/retoma em 2025-01-31/);
    const next = collectionRange(
      readPncpConfig({ ibgeCode: IBGE }),
      r.nextCursor,
      new Date("2026-12-04T12:00:00Z"),
    );
    expect(day(next.start)).toBe("2025-01-30");
  });

  it("sem tempo para o histórico, o cursor não anda", async () => {
    let t = 0;
    const r = await collectPncpPrioritized(
      readPncpConfig({ ibgeCode: IBGE, maxRunMinutes: 15 }),
      range,
      async () => {
        t += 10 * 60_000;
        return [];
      },
      () => t,
    );
    const next = collectionRange(readPncpConfig({ ibgeCode: IBGE }), r.nextCursor, range.end);
    expect(day(next.start)).toBe("2025-01-01");
    expect(r.warnings?.join(" ")).toMatch(/não avançou/);
  });

  it("atraso pequeno ou recentDays 0: ordem normal", async () => {
    const calls: string[] = [];
    await collectPncpPrioritized(
      readPncpConfig({ ibgeCode: IBGE, recentDays: 0, windowDays: 300 }),
      range,
      async (a) => {
        calls.push(day(a));
        return [];
      },
    );
    expect(calls[0]).toBe("2025-01-01");
  });

  it("tudo fora do ar continua sendo erro", async () => {
    await expect(
      collectPncpPrioritized(readPncpConfig({ ibgeCode: IBGE }), range, async () => {
        throw new TypeError("terminated");
      }),
    ).rejects.toThrow(/terminated/);
  });
});
