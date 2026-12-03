import { describe, expect, it } from "vitest";
import { cityMetrics, perCapita } from "../src/compare";

const r = (coluna: string, cod_conta: string, conta: string, valor: number, extra = {}) => ({
  rotulo: "Padrão",
  coluna,
  cod_conta,
  conta,
  valor,
  populacao: 279205,
  ...extra,
});

describe("cityMetrics", () => {
  it("lê receita, impostos, saúde, educação e dívida da fonte e a população do SICONFI", () => {
    const m = cityMetrics({
      rreo01: [
        r(
          "PREVISÃO ATUALIZADA (a)",
          "ReceitasExcetoIntraOrcamentarias",
          "RECEITAS (I)",
          1368717745.77,
        ),
        r("Até o Bimestre (c)", "ReceitasExcetoIntraOrcamentarias", "RECEITAS (I)", 1359289163.56),
        r("Até o Bimestre (c)", "Impostos", "Impostos", 274658380.84),
      ],
      rreo02: [
        r("DOTAÇÃO ATUALIZADA (a)", "RREO2TotalDespesas", "DESPESAS (I)", 100, { rotulo: "T" }),
        r("DOTAÇÃO ATUALIZADA (a)", "RREO2TotalDespesas", "Saúde", 40, { rotulo: "T" }),
        r("DOTAÇÃO ATUALIZADA (a)", "RREO2TotalDespesas", "Educação", 30, { rotulo: "T" }),
      ],
      rgf02: [
        r("SALDO DO EXERCÍCIO ANTERIOR", "PercentualDaDCLSobreARCL", "% da DCL", 63.98),
        r("Até o 3º Quadrimestre", "PercentualDaDCLSobreARCL", "% da DCL", 62.06),
      ],
    });
    expect(m).toEqual({
      populacao: 279205,
      receita: 1359289163.56,
      impostos: 274658380.84,
      saude: 40,
      educacao: 30,
      despesaColuna: "DOTAÇÃO ATUALIZADA (a)",
      dividaPct: 62.06,
    });
  });
  it("sem documentos, tudo vazio (nunca zero inventado)", () => {
    expect(cityMetrics({})).toMatchObject({ populacao: null, receita: null, dividaPct: null });
  });
  it("por habitante só com valor e população", () => {
    expect(perCapita(1359289163.56, 279205)).toBe(4868.43);
    expect(perCapita(null, 1)).toBeNull();
    expect(perCapita(1, null)).toBeNull();
  });
});
