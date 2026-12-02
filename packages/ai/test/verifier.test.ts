import { describe, expect, it } from "vitest";
import { Evidence, extractFigures, graviTools, numberKey, verifyAnswer } from "../src";

describe("verificador do Gravi", () => {
  const evidence = new Evidence();
  evidence.add([
    { kind: "contract", url: "/contratos/abc", title: "Contrato 12/2025", valor: "1234567.80" },
    { kind: "procurement", url: "/licitacoes/xyz", estimado: "R$ 50.000,00" },
  ]);
  const base = { allowedUrls: evidence.urls, evidence: evidence.text, insufficient: false };

  it("normaliza números em formatos diferentes", () => {
    expect(numberKey("R$ 1.234.567,80")).toBe("1234567,8");
    expect(numberKey("1234567.80")).toBe("1234567,8");
    expect(numberKey("50.000,00")).toBe("50000");
  });

  it("aprova resposta com valores e fontes vindos das ferramentas", () => {
    const r = verifyAnswer({
      ...base,
      answer: "O contrato 12/2025 vale R$ 1.234.567,80 e a licitação estimou R$ 50.000,00.",
      sources: ["/contratos/abc", "/licitacoes/xyz"],
    });
    expect(r).toEqual({ ok: true, problems: [] });
  });

  it("reprova valor inventado", () => {
    const r = verifyAnswer({
      ...base,
      answer: "O total foi R$ 2.000.000,00.",
      sources: ["/contratos/abc"],
    });
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toMatch(/Número sem origem/);
  });

  it("reprova fonte que não veio das ferramentas", () => {
    const r = verifyAnswer({
      ...base,
      answer: "Veja o portal.",
      sources: ["https://exemplo.invalid/x"],
    });
    expect(r.ok).toBe(false);
  });

  it("exige fonte quando há resposta com dados, mas aceita 'dados insuficientes' sem fonte", () => {
    expect(verifyAnswer({ ...base, answer: "Algo.", sources: [] }).ok).toBe(false);
    expect(
      verifyAnswer({ ...base, insufficient: true, answer: "Não encontrei dados.", sources: [] }).ok,
    ).toBe(true);
  });

  it("ignora anos e números de processo", () => {
    expect(extractFigures("Em 2025, o processo 123/2024 teve R$ 10,00")).toEqual(["10"]);
  });
});

describe("ferramenta somar_valores", () => {
  it("soma em centavos, sem erro de ponto flutuante", async () => {
    const ev = new Evidence();
    const tools = graviTools(
      { search: async () => [], procurement: async () => null, contract: async () => null },
      ev,
      {},
    );
    const sum = tools.find((t) => t.name === "somar_valores")!;
    const out = JSON.parse(String(await sum.run({ valores: ["0.10", "0.20", "1000000.05"] })));
    expect(out.total).toBe("1000000.35");
    expect(out.total_formatado).toMatch(/R\$\s1\.000\.000,35/);
  });
});
