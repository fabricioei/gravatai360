import { describe, expect, it } from "vitest";
import {
  comparePrice,
  hasBdi,
  normalizeItemDescription,
  normalizeUnit,
  priceKey,
  priceStats,
  summarizePriceExcess,
} from "../src/price-reference";

const s = (agencyCode: string, unitPrice: number) => ({ agencyCode, unitPrice });

describe("referência de preço", () => {
  it("normaliza descrição: acentos, pontuação e referência ao termo/edital", () => {
    expect(normalizeItemDescription("Açúcar mascavo.")).toBe("acucar mascavo");
    expect(normalizeItemDescription("Camiseta gola careca (Conforme termo de referência).")).toBe(
      "camiseta gola careca",
    );
    expect(normalizeItemDescription("Papel A4, 75g - conforme edital")).toBe("papel a4 75g");
  });

  it("normaliza unidade e recusa preço global ou descrição genérica", () => {
    expect(normalizeUnit("Unid.")).toBe("UN");
    expect(normalizeUnit("und")).toBe("UN");
    expect(normalizeUnit("Kg")).toBe("KG");
    expect(normalizeUnit("cpr")).toBe("COM");
    expect(priceKey("Metildopa 250mg.", "COM")).toBe("metildopa 250mg|COM");
    expect(priceKey("Material", "UN")).toBeNull();
    expect(priceKey("Pavimentação asfáltica completa", "VB")).toBeNull();
    expect(hasBdi("0.00", "")).toBe(false);
    expect(hasBdi("", "20.95")).toBe(true);
  });

  it("calcula mediana e quartis", () => {
    const st = priceStats([s("1", 10), s("2", 8), s("3", 12), s("1", 9), s("4", 11)])!;
    expect(st).toMatchObject({
      samples: 5,
      agencies: 4,
      median: 10,
      q1: 9,
      q3: 11,
      min: 8,
      max: 12,
    });
    expect(priceStats([])).toBeNull();
  });

  it("marca acima da referência só com amostra suficiente e comparável", () => {
    const st = priceStats([s("1", 10), s("2", 10), s("3", 10), s("4", 10), s("5", 10)]);
    expect(comparePrice(12.5, st)).toEqual({ status: "ABOVE", pct: 25 });
    expect(comparePrice(12.4, st)).toEqual({ status: "WITHIN", pct: 24 });
    expect(comparePrice(8, st)).toEqual({ status: "WITHIN", pct: -20 });
    // Poucas compras ou poucos órgãos: sem alerta.
    const few = priceStats([s("1", 10), s("2", 10), s("3", 10), s("4", 10)]);
    expect(comparePrice(20, few).status).toBe("INSUFFICIENT");
    const oneAgency = priceStats([s("1", 10), s("1", 10), s("2", 10), s("2", 10), s("2", 10)]);
    expect(comparePrice(20, oneAgency).status).toBe("INSUFFICIENT");
    // Preços muito dispersos na base: o item não é comparável.
    const spread = priceStats([s("1", 1), s("2", 2), s("3", 10), s("4", 50), s("5", 100)]);
    expect(comparePrice(200, spread).status).toBe("NOT_COMPARABLE");
    expect(comparePrice(null, st)).toEqual({ status: "INSUFFICIENT", pct: null });
  });
});

describe("diferença estimada sobre a mediana", () => {
  it("soma (preço − mediana) × quantidade e deixa de fora item sem quantidade", () => {
    const r = summarizePriceExcess([
      { quantity: 40, awardedUnit: 560, median: 400, year: 2026 },
      { quantity: 1000, awardedUnit: 0.588, median: 0.3745, year: 2025 },
      { quantity: null, awardedUnit: 90, median: 50, year: 2025 },
      { quantity: 0, awardedUnit: 90, median: 50, year: 2024 },
    ]);
    expect(r.excess).toBe(6400 + 213.5);
    expect(r.paid).toBe(22400 + 588);
    expect(r.counted).toBe(2);
    expect(r.missingQuantity).toBe(2);
    expect(r.years).toEqual([2025, 2026]);
  });

  it("lista vazia ou sem diferença positiva dá zero", () => {
    expect(summarizePriceExcess([])).toEqual({
      excess: 0,
      paid: 0,
      counted: 0,
      missingQuantity: 0,
      years: [],
    });
    expect(
      summarizePriceExcess([{ quantity: 5, awardedUnit: 10, median: 10, year: 2026 }]).counted,
    ).toBe(0);
  });
});
