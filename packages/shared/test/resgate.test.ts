import { describe, expect, it } from "vitest";
import {
  rescueUpdatesBatchSchema,
  RESCUE_SUPPORT_BANDS,
  bandColor,
  bandOf,
  supportBreaks,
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

describe("faixas do mapa por bairro", () => {
  it("sem bairro com 3 ou mais, não há faixas", () => {
    expect(supportBreaks(2)).toEqual([]);
    expect(bandOf(5, [])).toBeNull();
  });
  it("faixas crescentes e o menor limite nunca abaixo de 3", () => {
    const b = supportBreaks(100);
    expect(b).toEqual([20, 40, 60, 80, 100]);
    expect(bandOf(3, b)).toBe(0);
    expect(bandOf(41, b)).toBe(2);
    expect(bandOf(100, b)).toBe(4);
    expect(bandOf(null, b)).toBeNull();
    expect(supportBreaks(4)).toEqual([3, 4]);
    expect(bandColor(0, 2)).toBe(RESCUE_SUPPORT_BANDS[0]);
    expect(bandColor(1, 2)).toBe(RESCUE_SUPPORT_BANDS[4]);
  });
});

describe("lote de novidades do monitor", () => {
  const item = {
    titulo: "Câmara protocola projeto do resgate",
    resumo: "Projeto foi protocolado e aguarda leitura em plenário.",
    fonte_url: "https://example.org/noticia",
    fonte_nome: "Câmara Municipal",
  };
  it("aceita item com fonte https", () => {
    expect(
      rescueUpdatesBatchSchema.safeParse({ formato: "g360.resgate/v1", itens: [item] }).success,
    ).toBe(true);
  });
  it("recusa fonte sem https, formato errado e lote grande", () => {
    expect(
      rescueUpdatesBatchSchema.safeParse({
        formato: "g360.resgate/v1",
        itens: [{ ...item, fonte_url: "http://example.org" }],
      }).success,
    ).toBe(false);
    expect(rescueUpdatesBatchSchema.safeParse({ formato: "x", itens: [item] }).success).toBe(false);
    expect(
      rescueUpdatesBatchSchema.safeParse({
        formato: "g360.resgate/v1",
        itens: Array(11).fill(item),
      }).success,
    ).toBe(false);
  });
});
