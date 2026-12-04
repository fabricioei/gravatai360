import { describe, expect, it } from "vitest";
import {
  IPTU_KINDS,
  TaxInputError,
  applyDiscounts,
  estimateIptu,
  estimateIptuChange,
  estimateItbi,
  formatRate,
  parseReais,
  progressiveTax,
  ufmFractionToCents,
  ufmToCents,
} from "../src/tributos";

// Tabela X da LC 09/2023: parcela fixa acumulada (em UFM) no início de cada faixa.
// Redação original (até 2026)
const TABELA_X_ANTIGA: Record<string, number[]> = {
  residencial: [0, 6, 20, 60, 164],
  nao_residencial: [0, 10, 26, 74, 194],
  terreno_z1: [0, 240, 1080],
  terreno_z2: [0, 100, 520],
  terreno_z3: [0, 68, 368],
};
// Anexo II da LC 16/2026 (a partir de 2027)
const TABELA_X: Record<string, number[]> = {
  residencial: [0, 4, 12, 32, 80],
  nao_residencial: [0, 4, 12, 32, 88],
  terreno_z1: [0, 96, 432],
  terreno_z2: [0, 48, 216],
  terreno_z3: [0, 32, 152],
};

describe("IPTU por faixas (art. 177 e Tabela X)", () => {
  it("as parcelas fixas da Tabela X batem com as alíquotas do art. 177 (nova e antiga)", () => {
    for (const k of IPTU_KINDS) {
      for (const [brackets, table] of [
        [k.brackets, TABELA_X],
        [k.previous, TABELA_X_ANTIGA],
      ] as const) {
        const fixed = table[k.key]!;
        brackets.forEach((_, i) => {
          const start = i === 0 ? 0 : brackets[i - 1]!.upToUfm!;
          // UFM = 1 real: valor venal em centavos = UFM × 100
          const { taxCents } = progressiveTax(BigInt(start) * 100n, brackets, "1");
          expect(Number(taxCents) / 100, `${k.key} faixa ${i + 1}`).toBe(fixed[i]);
        });
      }
    }
  });

  it("casa de R$ 200.000 com UFM de 2026 (alíquotas antigas)", () => {
    const r = estimateIptu("residencial", 20_000_000n, undefined, "previous");
    // limites: 4.000 UFM = 26.022,00; 8.000 = 52.044,00; 16.000 = 104.088,00; 32.000 = 208.176,00
    expect(r.steps.map((s) => s.toCents)).toEqual([
      2_602_200n,
      5_204_400n,
      10_408_800n,
      20_817_600n,
    ]);
    // 26.022×0,15% + 26.022×0,35% + 52.044×0,5% + 95.912×0,65% = 39,03 + 91,08 + 260,22 + 623,43
    expect(r.taxCents).toBe(3_903n + 9_108n + 26_022n + 62_343n);
    expect(r.valorVenalUfm).toBeCloseTo(30_743.23, 1);
  });

  it("terreno na zona 1 acima de 32.000 UFM usa a última faixa", () => {
    const r = estimateIptu("terreno_z1", ufmToCents(40_000));
    expect(r.steps).toHaveLength(3);
    expect(r.steps[2]!.toCents).toBeNull();
    // 432 UFM + 8.000 UFM × 1,5% = 552 UFM
    expect(r.taxCents).toBe(ufmToCents(552));
  });

  it("transição: aumento entra 25% em 2027 e completo em 2030", () => {
    // UFM = 1: referência 20.000 UFM residencial antigo = 60 + 4.000 × 0,65% = 86;
    // integral 40.000 UFM novo = 80 + 8.000 × 0,4% = 112; aumento 26
    const c = estimateIptuChange("residencial", 4_000_000n, 2_000_000n, "1");
    expect(c.reference!.taxCents).toBe(8_600n);
    expect(c.integral.taxCents).toBe(11_200n);
    expect(c.increaseCents).toBe(2_600n);
    expect(c.years.map((y) => y.taxCents)).toEqual([9_250n, 9_900n, 10_550n, 11_200n]);
  });

  it("transição: quando o novo imposto é menor, vale já em 2027", () => {
    const c = estimateIptuChange("residencial", 2_000_000n, 2_000_000n, "1");
    expect(c.integral.taxCents).toBeLessThan(c.reference!.taxCents);
    expect(c.increaseCents).toBe(0n);
    expect(c.years.every((y) => y.taxCents === c.integral.taxCents)).toBe(true);
  });

  it("descontos em sequência", () => {
    const { afterCents, parts } = applyDiscounts(100_000n, ["0.10", "0", "0.05"]);
    expect(parts.map((p) => p.cents)).toEqual([10_000n, 4_500n]);
    expect(afterCents).toBe(85_500n);
  });
});

describe("ITBI (art. 237)", () => {
  it("3% sem financiamento", () => {
    expect(estimateItbi(30_000_000n).taxCents).toBe(900_000n);
  });
  it("0,5% na parte financiada e 3% no resto", () => {
    const r = estimateItbi(30_000_000n, 20_000_000n);
    expect(r.financedTaxCents).toBe(100_000n);
    expect(r.restTaxCents).toBe(300_000n);
  });
  it("financiado maior que o imóvel é erro", () => {
    expect(() => estimateItbi(100n, 200n)).toThrow(TaxInputError);
  });
});

describe("leitura de valores", () => {
  it("aceita formatos brasileiros", () => {
    expect(parseReais("150.000", "o valor")).toBe(15_000_000n);
    expect(parseReais("R$ 150.000,50", "o valor")).toBe(15_000_050n);
    expect(parseReais("1500,5", "o valor")).toBe(150_050n);
  });
  it("rejeita vazio e texto", () => {
    expect(() => parseReais("", "o valor venal")).toThrow("Informe o valor venal.");
    expect(() => parseReais("abc", "o valor venal")).toThrow("Não entendi o valor venal.");
  });
  it("converte UFM fracionária", () => {
    expect(ufmFractionToCents(1)).toBe(651n);
    expect(ufmFractionToCents(100.5, "2")).toBe(20_100n);
  });
  it("formata alíquota", () => {
    expect(formatRate("0.035")).toBe("3,5%");
    expect(formatRate("0.0015")).toBe("0,15%");
  });
});
