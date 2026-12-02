import { describe, expect, it } from "vitest";
import { IptuInputError, parseIptuRule, simulateIptu, type IptuRule } from "../src/iptu";

// Regra FICTÍCIA, só para testar o motor. Não representa a legislação de nenhum município.
const base = {
  format: "g360.iptu/v1",
  fiscalYear: 2026,
  name: "Regra fictícia de teste",
  legalBasis: "Lei fictícia nº 0/2026",
  legalBasisUrl: "https://example.org/lei",
  effectiveFrom: "2026-01-01",
  zones: [{ key: "z1", label: "Zona 1", landValuePerM2: "100.00" }],
  buildingStandards: [{ key: "medio", label: "Médio", valuePerM2: "1000.00" }],
  factors: [
    {
      key: "esquina",
      label: "Esquina",
      applies: "land",
      options: [
        { key: "nao", label: "Não", factor: "1" },
        { key: "sim", label: "Sim", factor: "1.1" },
      ],
    },
  ],
  rateMode: "whole",
  rates: {
    RESIDENTIAL: [{ upTo: "100000.00", rate: "0.005" }, { rate: "0.008" }],
    NON_RESIDENTIAL: [{ rate: "0.01" }],
    VACANT_LAND: [{ rate: "0.02" }],
  },
  minimumTax: "50.00",
  singlePaymentDiscount: "0.10",
};

function rule(over: Record<string, unknown> = {}): IptuRule {
  const r = parseIptuRule({ ...base, ...over });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.data;
}

describe("regra de IPTU", () => {
  it("valida faixas, https e chaves", () => {
    const bad = parseIptuRule({
      ...base,
      legalBasisUrl: "http://x",
      rates: { ...base.rates, RESIDENTIAL: [{ rate: "0.01" }, { upTo: "10.00", rate: "0.02" }] },
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.issues.map((i) => i.path)).toEqual(
        expect.arrayContaining(["legalBasisUrl", "rates.RESIDENTIAL.0.upTo"]),
      );
    }
  });
});

describe("simulação de IPTU", () => {
  it("alíquota da faixa sobre todo o valor venal, com fator e comparação", () => {
    const r = simulateIptu(rule(), {
      use: "RESIDENTIAL",
      zone: "z1",
      landArea: "300",
      builtArea: "80.5",
      standard: "medio",
      factors: { esquina: "sim" },
      previousTax: "700,00",
    });
    // terreno 300 × 100 × 1,1 = 33.000; construção 80,5 × 1.000 = 80.500; venal 113.500 → 0,8%
    expect(r.venal).toBe(11_350_000n);
    expect(r.final).toBe(90_800n);
    expect(r.difference).toBe(20_800n);
    expect(r.steps[0]!.formula).toContain("× 1.1 (Esquina: Sim)");
  });

  it("progressiva por faixas, mínimo e desconto à vista", () => {
    const rr = rule({
      rateMode: "marginal",
      rates: {
        ...base.rates,
        NON_RESIDENTIAL: [{ upTo: "10000.00", rate: "0.01" }, { rate: "0.02" }],
      },
    });
    const r = simulateIptu(rr, {
      use: "NON_RESIDENTIAL",
      zone: "z1",
      landArea: "100",
      builtArea: "10",
      standard: "medio",
      singlePayment: true,
    });
    // venal 20.000 → 10.000×1% + 10.000×2% = 300; à vista −10% = 270
    expect(r.gross).toBe(30_000n);
    expect(r.final).toBe(27_000n);
    expect(r.warnings[0]).toMatch(/Esquina/);

    const min = simulateIptu(rule(), {
      use: "RESIDENTIAL",
      zone: "z1",
      landArea: "1",
      builtArea: "1",
      standard: "medio",
    });
    expect(min.final).toBe(5_000n);
  });

  it("terreno sem construção ignora área construída e recusa entrada inválida", () => {
    const r = simulateIptu(rule(), { use: "VACANT_LAND", zone: "z1", landArea: "250" });
    expect(r.final).toBe(50_000n); // 25.000 × 2%
    expect(() => simulateIptu(rule(), { use: "VACANT_LAND", zone: "zx", landArea: "1" })).toThrow(
      IptuInputError,
    );
    expect(() => simulateIptu(rule(), { use: "RESIDENTIAL", zone: "z1", landArea: "1,5" })).toThrow(
      IptuInputError,
    );
  });
});
