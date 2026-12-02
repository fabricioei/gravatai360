import { describe, expect, it } from "vitest";
import { HOME_INDICATORS, MOBILE_NAV, SHORTCUTS } from "@/lib/site";

describe("configuração de navegação", () => {
  it("menu inferior do celular tem exatamente 5 itens", () => {
    expect(MOBILE_NAV.map((i) => i.label)).toEqual([
      "Início",
      "Dados",
      "Participar",
      "Cidade",
      "Perfil",
    ]);
  });
  it("8 atalhos principais", () => {
    expect(SHORTCUTS).toHaveLength(8);
  });
  it("9 indicadores financeiros com chaves únicas", () => {
    expect(new Set(HOME_INDICATORS.map((i) => i.key)).size).toBe(9);
  });
});
