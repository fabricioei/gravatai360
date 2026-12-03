import { describe, expect, it } from "vitest";
import { RGF_DEBT, RGF_PERSONNEL, debtSummary, personnelSummary } from "../src/rgf";
import type { RreoRowInput } from "../src/rreo";

// Formato e valores reais do SICONFI para Gravataí (RGF 2025, 3º quadrimestre), recortados.
const debtCols = [
  "SALDO DO EXERCÍCIO ANTERIOR",
  "Até o 1º Quadrimestre",
  "Até o 2º Quadrimestre",
  "Até o 3º Quadrimestre",
];
const d = (cod: string, conta: string, prev: number, last: number | null): RreoRowInput[] =>
  debtCols.map((coluna, i) => ({
    rotulo: "Padrão",
    coluna,
    cod_conta: cod,
    conta,
    valor: i === 0 ? prev : i === 3 ? last : prev,
  }));
const anexo02 = [
  ...d("DividaConsolidada", "DÍVIDA CONSOLIDADA - DC (I)", 744000537.06, 755418190.36),
  ...d("RGF2Financiamentos", "Financiamentos", 290044921.2, 245617004.1),
  ...d(
    "RestosAPagarProcessadosExcetoPrecatorios",
    "(-) Restos a Pagar Processados",
    73881816.8,
    91552889.3,
  ),
  ...d(
    "DividaConsolidadaLiquida",
    "DÍVIDA CONSOLIDADA LÍQUIDA (DCL) (III) = (I - II)",
    715899449.17,
    760479623.33,
  ),
  ...d("PercentualDaDCLSobreARCL", "% da DCL sobre a RCL AJUSTADA (III/VI)", 63.98, 62.06),
];

describe("debtSummary", () => {
  it("usa o saldo anterior e o último quadrimestre publicado, sem recalcular", () => {
    const s = debtSummary(anexo02)!;
    expect(s.columns[s.previous]).toBe("SALDO DO EXERCÍCIO ANTERIOR");
    expect(s.columns[s.latest]).toBe("Até o 3º Quadrimestre");
    expect(s.get(RGF_DEBT.dcl)!.values[s.latest]).toBe(760479623.33);
    expect(s.get(RGF_DEBT.pctDcl)).toMatchObject({ percent: true });
    expect(s.lines.map((l) => [l.conta, l.group])).toEqual([
      ["DÍVIDA CONSOLIDADA - DC (I)", true],
      ["Financiamentos", false],
      ["(-) Restos a Pagar Processados", false],
      ["DÍVIDA CONSOLIDADA LÍQUIDA (DCL) (III) = (I - II)", true],
      ["% da DCL sobre a RCL AJUSTADA (III/VI)", false],
    ]);
  });
  it("no meio do ano, o último quadrimestre é o último com valor", () => {
    const partial = anexo02.map((r) =>
      r.coluna === "Até o 3º Quadrimestre" ? { ...r, valor: null } : r,
    );
    const s = debtSummary(partial)!;
    expect(s.columns[s.latest]).toBe("Até o 2º Quadrimestre");
  });
  it("sem colunas de quadrimestre não mostra nada", () => {
    expect(debtSummary([{ coluna: "X", conta: "A", valor: 1 }])).toBeNull();
  });
});

describe("personnelSummary", () => {
  const months = ["<MR-1>", "<MR>"];
  const p = (cod: string, conta: string, total: number): RreoRowInput[] => [
    ...months.map((coluna) => ({ rotulo: "Padrão", coluna, cod_conta: cod, conta, valor: 1 })),
    {
      rotulo: "Padrão",
      coluna: "TOTAL (ÚLTIMOS 12 MESES) (a)",
      cod_conta: cod,
      conta,
      valor: total,
    },
  ];
  const anexo01 = [
    ...p("DespesaComPessoalBruta", "DESPESA BRUTA COM PESSOAL (I)", 675501472.4),
    ...p("DespesaComPessoalAtivoBruta", "Pessoal Ativo", 495527138.11),
    ...p("DespesaComPessoalLiquida", "DESPESA LÍQUIDA COM PESSOAL (III) = (I - II)", 543120107.96),
    {
      rotulo: "Padrão",
      coluna: "Valor",
      cod_conta: "ReceitaCorrenteLiquidaLimiteLegal",
      conta: "RECEITA CORRENTE LIQUIDA - RCL (IV)",
      valor: 1228732437.7,
    },
  ];
  it("separa a despesa (total de 12 meses) das linhas de limite", () => {
    const s = personnelSummary(anexo01)!;
    expect(s.monthColumns).toEqual(["<MR-1>", "<MR>"]);
    expect(s.expense.map((l) => l.codConta)).toEqual([
      RGF_PERSONNEL.bruta,
      RGF_PERSONNEL.ativo,
      RGF_PERSONNEL.liquida,
    ]);
    expect(s.get(RGF_PERSONNEL.liquida)!.values[s.total]).toBe(543120107.96);
    expect(s.limits).toHaveLength(1);
    expect(s.columns[s.limits[0]!.columns[0]!]).toBe("Valor");
    expect(s.limits[0]!.line.values[s.limits[0]!.columns[0]!]).toBe(1228732437.7);
  });
});
