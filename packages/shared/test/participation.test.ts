import { describe, expect, it } from "vitest";
import {
  consultationSchema,
  consultationState,
  contentSignals,
  ideaSchema,
  questionProtocol,
} from "../src/participation";

describe("participação", () => {
  it("valida ideia e descarta campos opcionais vazios", () => {
    const ok = ideaSchema.safeParse({
      title: "Mais iluminação na praça central",
      category: "Zeladoria e iluminação",
      problem: "A praça fica escura à noite e as pessoas evitam passar por lá.",
      proposal: "Trocar as lâmpadas por LED e instalar mais postes nos caminhos.",
      justification: "   ",
    });
    expect(ok.success).toBe(true);
    expect(ok.data?.justification).toBeUndefined();
    const bad = ideaSchema.safeParse({ title: "curto", category: "X", problem: "", proposal: "" });
    expect(bad.success).toBe(false);
  });

  it("marca dados pessoais e abuso sem decidir", () => {
    expect(contentSignals("Meu CPF é 123.456.789-01").map((s) => s.key)).toContain("cpf");
    expect(contentSignals("Liga (51) 99999-1234").map((s) => s.key)).toContain("phone");
    expect(contentSignals("escreve pra fulano@exemplo.com").map((s) => s.key)).toContain("email");
    expect(
      contentSignals("A PRAÇA ESTÁ ABANDONADA HÁ MESES E NINGUÉM FAZ NADA").map((s) => s.key),
    ).toContain("caps");
    expect(contentSignals("Texto normal sobre a praça, com 2 bancos quebrados.")).toEqual([]);
  });

  it("protocolo e estado da consulta", () => {
    expect(questionProtocol(new Date("2026-12-02T00:00:00Z"), () => 0)).toBe("G360-2026-AAAAAA");
    const c = {
      opensAt: new Date("2026-12-01T00:00:00Z"),
      closesAt: new Date("2026-12-10T00:00:00Z"),
    };
    expect(consultationState(c, new Date("2026-11-30T00:00:00Z"))).toBe("SCHEDULED");
    expect(consultationState(c, new Date("2026-12-05T00:00:00Z"))).toBe("OPEN");
    expect(consultationState(c, new Date("2026-12-10T00:00:00Z"))).toBe("CLOSED");
    expect(
      consultationSchema.safeParse({
        title: "Consulta sobre ciclovias",
        description: "Descrição longa o bastante para passar na validação.",
        opensAt: "2026-12-10T00:00:00-03:00",
        closesAt: "2026-12-01T00:00:00-03:00",
      }).success,
    ).toBe(false);
  });
});

describe("mural de opiniões", () => {
  it("aceita tema conhecido e recusa tema inventado ou texto curto", async () => {
    const { opinionSchema, opinionTopicLabel } = await import("../src/participation");
    expect(
      opinionSchema.safeParse({ topic: "saude", body: "Posto do meu bairro melhorou muito." })
        .success,
    ).toBe(true);
    expect(opinionSchema.safeParse({ topic: "xyz", body: "Texto suficiente aqui." }).success).toBe(
      false,
    );
    expect(opinionSchema.safeParse({ topic: "saude", body: "curto" }).success).toBe(false);
    expect(opinionTopicLabel("transito")).toBe("Trânsito e ônibus");
    expect(opinionTopicLabel("nada")).toBeNull();
  });

  it("normaliza texto para achar envio repetido", async () => {
    const { normalizeForDuplicate } = await import("../src/participation");
    expect(normalizeForDuplicate("  Ônibus ATRASADO!!! ")).toBe(
      normalizeForDuplicate("onibus atrasado"),
    );
  });
});
