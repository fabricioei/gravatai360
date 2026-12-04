import { describe, expect, it } from "vitest";
import {
  coverPlacement,
  dailyCumulative,
  looksAutomated,
  neighborhoodKey,
  normalizeEmailForDedupe,
  publicCount,
  rescueMessageSchema,
  rescueSignatureSchema,
} from "../src/resgate";

describe("resgate voluntário", () => {
  it("normaliza e-mail para evitar assinatura duplicada", () => {
    expect(normalizeEmailForDedupe(" Maria.Silva+campanha@Gmail.com ")).toBe(
      "mariasilva@gmail.com",
    );
    expect(normalizeEmailForDedupe("m.silva@googlemail.com")).toBe("msilva@gmail.com");
    expect(normalizeEmailForDedupe("joao.p+x@empresa.com.br")).toBe("joao.p@empresa.com.br");
  });

  it("agrupa grafias do mesmo bairro", () => {
    expect(neighborhoodKey("  Bairro  São Geraldo ")).toBe("sao geraldo");
    expect(neighborhoodKey("SAO GERALDO")).toBe("sao geraldo");
    expect(neighborhoodKey("Parque dos Anjos")).toBe("parque dos anjos");
  });

  it("não divulga contagens pequenas por bairro", () => {
    expect(publicCount(2)).toBeNull();
    expect(publicCount(3)).toBe(3);
  });

  it("valida assinatura e exige consentimento", () => {
    const base = { name: "Ana Souza", neighborhood: "Centro", email: "ana@exemplo.com" };
    expect(rescueSignatureSchema.safeParse(base).success).toBe(false);
    const ok = rescueSignatureSchema.parse({ ...base, consent: "on" });
    expect(ok.publishName).toBe(false);
    expect(rescueSignatureSchema.safeParse({ ...base, consent: "on", email: "x" }).success).toBe(
      false,
    );
  });

  it("recado do mural precisa de texto ou foto autorizada", () => {
    const base = { supportFor: "ambos", publishConsent: "on" };
    expect(rescueMessageSchema.safeParse(base).success).toBe(false);
    expect(rescueMessageSchema.safeParse({ ...base, message: "Força!" }).success).toBe(true);
    expect(rescueMessageSchema.safeParse({ ...base, photoConsent: "on" }).success).toBe(true);
  });

  it("detecta envio automático", () => {
    expect(looksAutomated({ website: "x" })).toBe(true);
    expect(looksAutomated({ startedAt: 1000 }, 2000)).toBe(true);
    expect(looksAutomated({ startedAt: 1000 }, 9000)).toBe(false);
  });

  it("enquadra a foto sem deixar fundo vazio", () => {
    const p = coverPlacement({ width: 2000, height: 1000 }, { width: 1000, height: 1000 }, 1, {
      x: 5,
      y: 0,
    });
    expect(p.height).toBe(1000);
    expect(p.width).toBe(2000);
    expect(p.x).toBe(0); // preso à borda esquerda
    const z = coverPlacement({ width: 1000, height: 1000 }, { width: 500, height: 500 }, 2, {
      x: 0,
      y: 0,
    });
    expect(z.width).toBe(1000);
    expect(z.x).toBe(-250);
  });

  it("acumula a evolução diária preenchendo dias vazios", () => {
    expect(
      dailyCumulative([
        { day: "2026-12-03", count: 2 },
        { day: "2026-12-01", count: 1 },
      ]),
    ).toEqual([
      { day: "2026-12-01", count: 1, total: 1 },
      { day: "2026-12-02", count: 0, total: 1 },
      { day: "2026-12-03", count: 2, total: 3 },
    ]);
  });
});
