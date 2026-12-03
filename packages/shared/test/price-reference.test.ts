import { describe, expect, it } from "vitest";
import {
  comparePrice,
  hasBdi,
  normalizeItemDescription,
  normalizeUnit,
  priceKey,
  priceStats,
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
