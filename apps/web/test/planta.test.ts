import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { PLANTA_TOTAL, buscarRua, normalizar } = await import("@/lib/planta");

describe("busca na planta de valores 2027", () => {
  it("tem a tabela inteira publicada no Diário Oficial", () => {
    expect(PLANTA_TOTAL).toEqual({ trechos: 20585, logradouros: 2979, bairros: 246 });
  });

  it("acha a rua sem acento e com o tipo abreviado", () => {
    const { ruas } = buscarRua("r julio verne");
    expect(ruas[0]).toMatchObject({
      nome: "RUA JÚLIO VERNE",
      bairro: "PARQUE RES. SAO VICENTE",
      min: "108.2161",
      max: "108.2161",
    });
    expect(ruas[0]!.trechos[0]).toEqual({ secao: 74, lado: "D", ufm: "108.2161" });
  });

  it("filtra pelo bairro escrito junto e mostra a faixa de preços da rua", () => {
    const { ruas } = buscarRua("Euclides Linck Renascença");
    expect(ruas).toHaveLength(1);
    expect(ruas[0]).toMatchObject({ min: "130.9661", max: "149.8732" });
  });

  it("não acha nada para texto vazio ou só com palavras de ligação", () => {
    expect(buscarRua("").total).toBe(0);
    expect(buscarRua("de da").total).toBe(0);
    expect(normalizar("São  José (Santa Cruz)")).toBe("SAO JOSE SANTA CRUZ");
  });
});

describe("ordem dos resultados", () => {
  it("põe primeiro a rua cujo nome começa pelo que foi digitado", () => {
    expect(buscarRua("euclides linck").ruas[0]!.nome).toBe("RUA EUCLIDES LINCK");
  });
});
