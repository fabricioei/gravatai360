import { describe, expect, it } from "vitest";
import {
  applyRate,
  centsToDecimalString,
  parseToCents,
  percentChange,
  sumCents,
} from "../src/money";

describe("money", () => {
  it("converte formatos brasileiros e internacionais", () => {
    expect(parseToCents("1.234,56")).toBe(123456n);
    expect(parseToCents("1234.56")).toBe(123456n);
    expect(parseToCents("R$ 10,5")).toBe(1050n);
    expect(parseToCents("-3,00")).toBe(-300n);
  });
  it("rejeita formatos ambíguos", () => {
    expect(() => parseToCents("12.345.67")).toThrow();
    expect(() => parseToCents("abc")).toThrow();
  });
  it("soma sem erro de ponto flutuante", () => {
    expect(centsToDecimalString(sumCents([parseToCents("0.1"), parseToCents("0.2")]))).toBe("0.30");
  });
  it("variação percentual", () => {
    expect(percentChange(10000n, 11000n)).toBeCloseTo(0.1, 6);
    expect(percentChange(0n, 100n)).toBeNull();
  });
  it("aplica alíquota com arredondamento meio-para-cima", () => {
    expect(applyRate(100000n, "0.0085")).toBe(850n);
    expect(applyRate(333n, "0.5")).toBe(167n);
    expect(() => applyRate(1n, "1e-3")).toThrow();
  });
});
