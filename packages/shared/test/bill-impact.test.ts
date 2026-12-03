import { describe, expect, it } from "vitest";
import { billCanHaveImpact, billFamily, billReferences, billStageEffect } from "../src/bill-impact";

describe("tipo da matéria", () => {
  it("reconhece os tipos como vêm das páginas de sessão da Câmara", () => {
    expect(billFamily("Requerimento")).toBe("request");
    expect(billFamily("Pedido de Informações")).toBe("information");
    expect(billFamily("Moção")).toBe("motion");
    expect(billFamily("Indicação")).toBe("suggestion");
    expect(billFamily("Correspondências")).toBe("record");
    expect(billFamily("Ata")).toBe("record");
    expect(billFamily("Projeto de Lei")).toBe("law");
    expect(billFamily("Projeto de Lei do Executivo")).toBe("law");
    expect(billFamily("Projeto de Lei Complementar")).toBe("law");
    expect(billFamily("Projeto de Emenda a Lei Organica")).toBe("law");
    expect(billFamily("Projeto de Decreto Legislativo")).toBe("legislativeDecree");
    expect(billFamily("Emenda Modificativa (Projeto de Lei Complementar 6/2026)")).toBe(
      "amendment",
    );
    expect(billFamily("Mensagem Retificativa (Projeto de Lei do Executivo 89/2026)")).toBe(
      "amendment",
    );
    expect(billFamily("Algo novo")).toBeNull();
  });

  it("só pede à IA o efeito do que pode mudar regras", () => {
    expect(billCanHaveImpact("Projeto de Lei do Executivo")).toBe(true);
    expect(billCanHaveImpact("Emenda Aditiva (Projeto de Lei do Executivo 81/2026)")).toBe(true);
    expect(billCanHaveImpact("Requerimento")).toBe(false);
    expect(billCanHaveImpact("Moção")).toBe(false);
    expect(billCanHaveImpact("Algo novo")).toBe(false);
  });
});

describe("etapa", () => {
  it("diz se já vale, se ainda é proposta ou se parou", () => {
    expect(billStageEffect("Projeto de Lei", "FILED")).toMatch(/proposta/);
    expect(billStageEffect("Projeto de Lei", "APPROVED")).toMatch(/ainda não está valendo/);
    expect(billStageEffect("Projeto de Lei", "PUBLISHED")).toMatch(/Já virou lei/);
    expect(billStageEffect("Projeto de Lei", "REJECTED")).toMatch(/não muda nada/);
    expect(billStageEffect("Projeto de Lei", "VETOED")).toMatch(/vetado/);
    expect(billStageEffect("Requerimento", "APPROVED")).toBeNull();
  });
});

describe("projetos citados", () => {
  it("acha o projeto citado na ementa e no tipo", () => {
    expect(
      billReferences(
        "Requerimento",
        "Requer a inclusão do Projeto de Lei Complementar nº 06/2026, referente ao IPTU, na pauta.",
      ),
    ).toEqual([{ kind: "Projeto de Lei Complementar", number: 6, year: 2026 }]);
    expect(billReferences("Emenda Modificativa (Projeto de Lei do Executivo 89/2026)", "")).toEqual(
      [{ kind: "Projeto de Lei do Executivo", number: 89, year: 2026 }],
    );
    expect(billReferences("Mensagem", "MENSAGEM RETIFICATIVA AO PL 89/2026")).toEqual([
      { kind: "Projeto de Lei", number: 89, year: 2026 },
    ]);
  });

  it("ignora citação sem número e ano e não repete", () => {
    expect(billReferences("Emenda", "Emenda Modificativa ao Artigo 8º.")).toEqual([]);
    expect(
      billReferences("PLC 6/2026", "Altera o Projeto de Lei Complementar nº 6/2026"),
    ).toHaveLength(1);
    expect(billReferences("x", "Ofício 449/2026 e Lei Municipal nº 3.988/2018")).toEqual([]);
  });
});
