import { describe, expect, it } from "vitest";
import { dcaPopulation, dcaTax } from "../src/dca";

// Linhas no formato real conferido (Gravataí, DCA 2024, Anexo I-C); valores copiados da resposta.
const rows = [
  {
    exercicio: 2024,
    rotulo: "Padrão",
    coluna: "Receitas Brutas Realizadas",
    cod_conta: "RO1.1.1.4.51.1.0",
    conta: "1.1.1.4.51.1.0 - Imposto sobre Serviços de Qualquer Natureza - ISSQN",
    valor: 95082587.87,
    populacao: 280000,
  },
  {
    exercicio: 2024,
    rotulo: "Padrão",
    coluna: "Outras Deduções da Receita",
    cod_conta: "RO1.1.1.4.51.1.0",
    conta: "1.1.1.4.51.1.0 - Imposto sobre Serviços de Qualquer Natureza - ISSQN",
    valor: 98449.42,
  },
  {
    exercicio: 2024,
    rotulo: "Padrão",
    coluna: "Receitas Brutas Realizadas",
    cod_conta: "RO1.1.1.2.50.0.0",
    conta: "1.1.1.2.50.0.0 - Imposto sobre a Propriedade Predial e Territorial Urbana",
    valor: 58186368.21,
  },
];

describe("DCA Anexo I-C", () => {
  it("lê bruto e deduções do ISS como publicados", () => {
    expect(dcaTax(rows, "iss")).toEqual({
      conta: "1.1.1.4.51.1.0 - Imposto sobre Serviços de Qualquer Natureza - ISSQN",
      bruta: 95082587.87,
      deducoes: [{ coluna: "Outras Deduções da Receita", valor: 98449.42 }],
    });
    expect(dcaTax(rows, "iptu")?.bruta).toBe(58186368.21);
  });
  it("conta ausente = null (não zero)", () => {
    expect(dcaTax(rows, "itbi")).toBeNull();
  });
  it("população do SICONFI", () => {
    expect(dcaPopulation(rows)).toBe(280000);
    expect(dcaPopulation([])).toBeNull();
  });
});
