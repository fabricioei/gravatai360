import { describe, expect, it } from "vitest";
import {
  AtendeFormatError,
  AtendeStaffAggregator,
  atendeDate,
  atendeDespesasCollector,
  atendePessoalCollector,
  parseAtendeExpenses,
  parseAtendeMoney,
} from "../src";

// Formato da documentação das APIs publicada no Portal da Transparência (conferida em 09/12/2026);
// nomes, documentos e valores fictícios.
const ROBOTS =
  "User-agent: *\nDisallow: /recurso*\nDisallow: /ged/*\nDisallow: *?*rot=*\nDisallow: *?*aca=*\nDisallow: *?*processo=*\nDisallow: *?*file=*\nCrawl-delay: 10\n";

const line = (o: Record<string, string>) => ({
  orgaoCodigo: "5",
  orgaoDescricao: "SECRETARIA DE TESTE",
  unidadeCodigo: "1",
  unidadeDescricao: "UNIDADE DE TESTE",
  fonteRecurso: "150010010000",
  fonteRecursoDescricao: "Recursos livres",
  cpfCnpjCredor: "11.222.333/0001-81",
  nomeCredor: "EMPRESA TESTE LTDA",
  valorEmpenhado: "1000.00",
  valorAnulado: "100.00",
  valorLiquidado: "800.00",
  valorRetido: "10.00",
  valorPago: "700.50",
  ...o,
});

describe("Atende.Net: utilitários", () => {
  it("lê valores com ponto decimal e no formato brasileiro", () => {
    expect(parseAtendeMoney("1041396.59")).toBe(1041396.59);
    expect(parseAtendeMoney("5.000,00")).toBe(5000);
    expect(parseAtendeMoney("0")).toBe(0);
    for (const v of ["", null, "abc", undefined]) expect(parseAtendeMoney(v)).toBeNull();
  });

  it("formata a data no fuso de Brasília", () => {
    expect(atendeDate(new Date("2026-01-01T02:00:00Z"))).toBe("31/12/2025");
    expect(atendeDate(new Date("2026-12-09T12:00:00Z"))).toBe("09/12/2026");
  });
});

describe("Atende.Net: despesas por credor", () => {
  it("agrupa por CNPJ e soma pessoas físicas sem guardar CPF nem nome", () => {
    const { docs, ignored } = parseAtendeExpenses(
      {
        status: "ok",
        retorno: [
          line({}),
          line({ unidadeCodigo: "2", valorPago: "1.00" }),
          line({ cpfCnpjCredor: "123.456.789-09", nomeCredor: "FULANO", valorPago: "50.00" }),
          line({ cpfCnpjCredor: "987.654.321-00", nomeCredor: "BELTRANO", valorPago: "25.25" }),
          line({ cpfCnpjCredor: "", nomeCredor: "SEM DOC" }),
        ],
      },
      2026,
      "09/12/2026",
    );
    expect(ignored).toBe(1);
    expect(docs).toHaveLength(2);
    const pj = docs.find((d) => d.cnpj === "11222333000181")!;
    expect(pj.nome).toBe("EMPRESA TESTE LTDA");
    expect(pj.linhas.map((l) => l.pago)).toEqual([700.5, 1]);
    const pf = docs.find((d) => d.cnpj === null)!;
    expect(pf.credoresPessoaFisica).toBe(2);
    expect(pf.linhas).toHaveLength(1);
    expect(pf.linhas[0]!.pago).toBe(75.25);
    const json = JSON.stringify(docs);
    for (const leak of ["FULANO", "BELTRANO", "12345678909", "123.456"])
      expect(json).not.toContain(leak);
  });

  it("recusa status diferente de ok e linha sem valores", () => {
    expect(() =>
      parseAtendeExpenses({ status: "erro", retorno: "Período inválido" }, 2026, "x"),
    ).toThrow(AtendeFormatError);
    expect(() =>
      parseAtendeExpenses({ status: "ok", retorno: [line({ valorPago: "" })] }, 2026, "x"),
    ).toThrow(AtendeFormatError);
  });

  it("confere o robots.txt e lê o ano anterior e o atual", async () => {
    const calls: string[] = [];
    const fetch = async (u: string) => {
      calls.push(u);
      if (u.endsWith("/robots.txt")) return new Response(ROBOTS);
      return new Response(JSON.stringify({ status: "ok", retorno: [line({})] }));
    };
    const r = await atendeDespesasCollector.run({
      fetch,
      now: () => new Date("2026-12-09T12:00:00Z"),
    });
    expect(calls).toEqual([
      "https://gravatai.atende.net/robots.txt",
      "https://gravatai.atende.net/api/WCPDadosAbertos/despesas?dataInicial=01/01/2025&dataFinal=31/12/2025",
      "https://gravatai.atende.net/api/WCPDadosAbertos/despesas?dataInicial=01/01/2026&dataFinal=09/12/2026",
    ]);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "despesas:2025:11222333000181",
      "despesas:2026:11222333000181",
    ]);
    expect(r.nextCursor).toBe("2026");
  });

  it("para se o robots.txt proibir a API", async () => {
    const fetch = async (u: string) =>
      u.endsWith("/robots.txt")
        ? new Response("User-agent: *\nDisallow: /api/\n")
        : new Response("{}");
    await expect(atendeDespesasCollector.run({ fetch })).rejects.toThrow(/robots/);
  });

  it("para com erro de formato quando a API devolve HTML (ex.: verificação anti-robô)", async () => {
    const fetch = async (u: string) =>
      u.endsWith("/robots.txt") ? new Response(ROBOTS) : new Response("<html>Verificação</html>");
    await expect(
      atendeDespesasCollector.run({ fetch, now: () => new Date("2026-12-09T12:00:00Z") }),
    ).rejects.toThrow(AtendeFormatError);
  });
});

describe("Atende.Net: quadro de pessoal", () => {
  const person = (o: Record<string, string>) => ({
    entidade: "PREFEITURA",
    matricula: "123",
    nome: "PESSOA TESTE",
    cpf: "***.999.000-**",
    situacao: "Trabalhando",
    admissao: "01/01/2020",
    regime: "ESTATUTÁRIO",
    classificacao: "EFETIVO",
    formaInvestidura: "CONCURSO PÚBLICO",
    centroCusto: "SECRETARIA DE EDUCAÇÃO",
    localTrabalho: "ESCOLA TESTE",
    cargo: "PROFESSOR",
    funcao: "",
    nivel: "A",
    salarioBase: "3.000,00",
    horario: "08:00 - 12:00",
    horasMensais: "100:00",
    horasSemanais: "20:00",
    ...o,
  });

  it("soma por cargo com mediana do salário base", () => {
    const a = new AtendeStaffAggregator();
    a.add(person({}));
    a.add(person({ salarioBase: "4.000,00", situacao: "Afastado" }));
    a.add(person({ salarioBase: "5.000,00" }));
    a.add(
      person({ cargo: "MOTORISTA", centroCusto: "SECRETARIA DE OBRAS", salarioBase: "2.000,00" }),
    );
    const s = a.snapshot("09/12/2026", 4, false);
    expect(s.cargos[0]).toMatchObject({
      cargo: "PROFESSOR",
      total: 3,
      afastados: 1,
      salarioBase: { n: 3, min: 3000, mediana: 4000, max: 5000 },
    });
    expect(s.lotacoes[0]).toEqual({ lotacao: "SECRETARIA DE EDUCAÇÃO", total: 3 });
    const json = JSON.stringify(s);
    for (const leak of ["PESSOA TESTE", "999.000", "ESCOLA TESTE", "08:00"])
      expect(json).not.toContain(leak);
  });

  it("lê todas as páginas e grava um registro só", async () => {
    const calls: string[] = [];
    const fetch = async (u: string) => {
      calls.push(u);
      if (u.endsWith("/robots.txt")) return new Response(ROBOTS);
      const pagina = Number(/pagina=(\d+)/.exec(u)![1]);
      return new Response(
        JSON.stringify({
          registros: [person({ cargo: `CARGO ${pagina}` })],
          paginaAtual: String(pagina),
          totalPaginas: 3,
          totalRegistros: 3,
        }),
      );
    };
    const r = await atendePessoalCollector.run({
      fetch,
      now: () => new Date("2026-12-09T12:00:00Z"),
    });
    expect(calls).toHaveLength(4);
    expect(r.records).toHaveLength(1);
    expect(r.records[0]!.data).toMatchObject({ lidos: 3, totalRegistros: 3, amostra: false });
    expect(r.warnings).toEqual([]);
  });

  it("não grava total parcial quando passa do limite de páginas", async () => {
    const fetch = async (u: string) =>
      u.endsWith("/robots.txt")
        ? new Response(ROBOTS)
        : new Response(
            JSON.stringify({
              registros: [person({})],
              paginaAtual: "1",
              totalPaginas: 5,
              totalRegistros: 5,
            }),
          );
    await expect(atendePessoalCollector.run({ fetch, config: { maxPages: 2 } })).rejects.toThrow(
      /nada gravado/,
    );
    const sample = await atendePessoalCollector.run({ fetch, dryRun: true });
    expect(sample.records[0]!.data.amostra).toBe(true);
  });
});
