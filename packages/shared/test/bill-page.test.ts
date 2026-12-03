import { describe, expect, it } from "vitest";
import { billNextStep, buildTimeline, tallyVotes } from "../src/bill-page";

describe("placar", () => {
  it("conta cada opção, separa ausente de informação indisponível e calcula percentuais", () => {
    const t = tallyVotes(["YES", "YES", "NO", "ABSENT", "UNAVAILABLE"]);
    expect(t.total).toBe(5);
    expect(t.counts).toMatchObject({ YES: 2, NO: 1, ABSTENTION: 0, ABSENT: 1, UNAVAILABLE: 1 });
    expect(t.pct).toMatchObject({ YES: 40, NO: 20, ABSENT: 20, UNAVAILABLE: 20 });
    expect(tallyVotes([]).pct.YES).toBe(0);
  });
});

describe("próximo passo", () => {
  it("não confunde requerimento aprovado com lei", () => {
    expect(billNextStep("Requerimento", "APPROVED")).toMatch(/Não há votação de lei/);
    expect(billNextStep("Projeto de Lei", "APPROVED")).toMatch(/publicado como lei/);
    expect(billNextStep("Projeto de Lei", "PUBLISHED")).toMatch(/Já é lei/);
    expect(billNextStep("Moção", "APPROVED")).toBeNull();
    expect(billNextStep("Projeto de Lei", "REJECTED")).toMatch(/rejeitada/);
  });
});

describe("linha do tempo", () => {
  it("só usa etapas com data, em ordem, sem repetir a mesma votação", () => {
    const d = (s: string) => new Date(`${s}T12:00:00Z`);
    const steps = buildTimeline({
      filedAt: d("2026-02-02"),
      sourceUrl: "https://x/p",
      documents: [
        { kind: "parecer", title: "Parecer CCJ", url: "https://x/a", date: d("2026-02-20") },
        { kind: "texto original", title: "Texto", url: "https://x/t", date: null },
      ],
      votes: [
        { votedAt: d("2026-03-10"), roundLabel: "", result: "Aprovado", sourceUrl: "https://x/s" },
        { votedAt: d("2026-03-10"), roundLabel: "", result: "Aprovado", sourceUrl: "https://x/s" },
      ],
      law: {
        kind: "Lei Ordinária",
        number: 1,
        year: 2026,
        publishedAt: d("2026-04-01"),
        officialUrl: "https://x/l",
      },
    });
    expect(steps.map((s) => s.title)).toEqual([
      "Protocolado",
      "Parecer",
      "Votado em plenário",
      "Publicado como lei",
    ]);
    expect(steps[2]!.detail).toBe("Resultado: Aprovado");
  });
});
