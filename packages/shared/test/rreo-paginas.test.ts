import { describe, expect, it } from "vitest";
import {
  expenseByFunction,
  isBudgetFunction,
  revenueLines,
  revenueSources,
  type RevenueLine,
  type RreoRowInput,
} from "../src/rreo";

// Formato e valores reais do SICONFI para Gravataí (RREO 2025, 6º bimestre, Anexo 01), recortados.
const cols = [
  "PREVISÃO INICIAL",
  "PREVISÃO ATUALIZADA (a)",
  "No Bimestre (b)",
  "% (b/a)",
  "Até o Bimestre (c)",
  "% (c/a)",
  "SALDO (a-c)",
];
const line = (cod: string, conta: string, v: number[]): RreoRowInput[] =>
  cols.map((coluna, i) => ({ rotulo: "Padrão", coluna, cod_conta: cod, conta, valor: v[i]! }));
const anexo01: RreoRowInput[] = [
  ...line(
    "ReceitasExcetoIntraOrcamentarias",
    "RECEITAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)",
    [1292035000, 1368717745.77, 256005808.72, 18.7, 1359289163.56, 99.31, 9428582.21],
  ),
  ...line(
    "ReceitasCorrentes",
    "RECEITAS CORRENTES",
    [1263637700, 1337560675.69, 249548222.45, 18.66, 1335621282.82, 99.86, 1939392.87],
  ),
  ...line(
    "Impostos",
    "Impostos",
    [283912000, 283912000, 49106040.53, 17.3, 274658380.84, 96.74, 9253619.16],
  ),
  // Uma linha de despesa no mesmo anexo não tem previsão: fica de fora.
  { rotulo: "Padrão", coluna: "DOTAÇÃO INICIAL", cod_conta: "X", conta: "DESPESAS", valor: 1 },
];

describe("revenueLines", () => {
  it("separa o total, mantém a ordem e usa o percentual da fonte", () => {
    const r = revenueLines(anexo01);
    expect(r.total).toMatchObject({
      level: 0,
      previsto: 1368717745.77,
      arrecadado: 1359289163.56,
      percentual: 99.31,
    });
    expect(r.lines.map((l) => [l.conta, l.level])).toEqual([
      ["RECEITAS CORRENTES", 1],
      ["Impostos", 2],
    ]);
    expect(r.lines[1]!.arrecadado).toBe(274658380.84);
  });
  it("sem a coluna de previsão não inventa nada", () => {
    expect(revenueLines([{ coluna: "OUTRA", conta: "A", valor: 1 }])).toEqual({
      total: null,
      lines: [],
    });
  });
});

describe("revenueSources", () => {
  const l = (conta: string, arrecadado: number): RevenueLine => ({
    codConta: null,
    conta,
    level: 1,
    previsto: arrecadado * 1.2,
    arrecadado,
    percentual: null,
  });
  // Nomes reais do Anexo 01 de Gravataí (2026, 5º bimestre): três totais tinham o mesmo valor das receitas.
  const real = [
    l("RECEITAS CORRENTES", 1200),
    l("IMPOSTOS, TAXAS E CONTRIBUIÇÕES DE MELHORIA", 286),
    l("TRANSFERÊNCIAS CORRENTES", 726),
    l("RECEITAS DE CAPITAL", 50),
    l("RECEITAS (INTRA-ORÇAMENTÁRIAS) (II)", 30),
    l("SUBTOTAL DAS RECEITAS (III) = (I + II)", 1250),
    l("TOTAL DAS RECEITAS (V) = (III + IV)", 1250),
    l("DÉFICIT (VI)", 0.5),
    l("TOTAL COM DÉFICIT (VII) = (V + VI)", 1250),
    l("SALDOS DE EXERCÍCIOS ANTERIORES", 10),
  ];
  it("tira totais, subtotais, déficit e saldos e ordena pelo arrecadado", () => {
    expect(revenueSources(real).map((x) => x.conta)).toEqual([
      "TRANSFERÊNCIAS CORRENTES",
      "IMPOSTOS, TAXAS E CONTRIBUIÇÕES DE MELHORIA",
    ]);
  });
  it("só com correntes e de capital, usa esses dois", () => {
    expect(
      revenueSources([
        l("RECEITAS CORRENTES", 9),
        l("TOTAL DAS RECEITAS", 10),
        l("RECEITAS DE CAPITAL", 1),
      ]).map((x) => x.conta),
    ).toEqual(["RECEITAS CORRENTES", "RECEITAS DE CAPITAL"]);
  });
  it("junta o mesmo grupo que reaparece nas intraorçamentárias", () => {
    const out = revenueSources([l("CONTRIBUIÇÕES", 100), l("Contribuições", 20), l("OUTRAS", 50)]);
    expect(out.map((x) => [x.conta, x.arrecadado])).toEqual([
      ["CONTRIBUIÇÕES", 120],
      ["OUTRAS", 50],
    ]);
    expect(out[0]!.percentual).toBeCloseTo(83.33, 1);
  });
});

describe("expenseByFunction", () => {
  const rot = "Total das Despesas Exceto Intra-Orçamentárias";
  const row = (conta: string, ini: number, atu: number, liq?: number): RreoRowInput[] => [
    { rotulo: rot, coluna: "DOTAÇÃO INICIAL", cod_conta: "RREO2TotalDespesas", conta, valor: ini },
    {
      rotulo: rot,
      coluna: "DOTAÇÃO ATUALIZADA (a)",
      cod_conta: "RREO2TotalDespesas",
      conta,
      valor: atu,
    },
    ...(liq === undefined
      ? []
      : [
          {
            rotulo: rot,
            coluna: "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (d)",
            cod_conta: "RREO2TotalDespesas",
            conta,
            valor: liq,
          },
        ]),
  ];
  const anexo02 = [
    ...row("DESPESAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)", 100, 110),
    ...row("Legislativa", 5, 6),
    ...row("Ação Legislativa", 5, 6),
    ...row("Saúde", 30, 40),
    ...row("Atenção Básica", 20, 25),
    ...row("FU10 - Administração Geral", 10, 15),
    { rotulo: "Outro grupo", coluna: "DOTAÇÃO INICIAL", conta: "Saúde", valor: 999 },
  ];
  it("agrupa subfunções sob a função e ordena pela dotação atualizada", () => {
    const e = expenseByFunction(anexo02)!;
    expect(e.columns[e.mainColumn]).toBe("DOTAÇÃO ATUALIZADA (a)");
    expect(e.total?.conta).toBe("DESPESAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)");
    expect(e.functions.map((f) => f.conta)).toEqual(["Saúde", "Legislativa"]);
    expect(e.functions[0]!.subfunctions.map((s) => s.conta)).toEqual([
      "Atenção Básica",
      "FU10 - Administração Geral",
    ]);
  });
  it("prefere a coluna de liquidado quando a fonte publica", () => {
    const e = expenseByFunction([...row("Saúde", 1, 2, 3), ...row("Educação", 1, 2, 9)])!;
    expect(e.columns[e.mainColumn]).toBe("DESPESAS LIQUIDADAS ATÉ O BIMESTRE (d)");
    expect(e.functions[0]!.conta).toBe("Educação");
  });
  it("reconhece as funções sem depender de acento ou caixa", () => {
    expect(isBudgetFunction("SAUDE")).toBe(true);
    expect(isBudgetFunction("Atenção Básica")).toBe(false);
  });
});
