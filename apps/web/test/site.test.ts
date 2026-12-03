import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_INDICATORS, MAIN_NAV, MOBILE_NAV, SHORTCUTS, SITE_MAP } from "@/lib/site";

const pageExists = (href: string) =>
  existsSync(path.join(__dirname, "../src/app", href.split(/[?#]/)[0]!, "page.tsx"));

describe("configuração de navegação", () => {
  it("menu inferior do celular tem exatamente 5 itens, o último leva ao mapa completo", () => {
    expect(MOBILE_NAV.map((i) => i.label)).toEqual([
      "Início",
      "Dinheiro",
      "Opinar",
      "Bairro",
      "Menu",
    ]);
    expect(MOBILE_NAV.at(-1)!.href).toBe("/menu");
  });
  it("8 atalhos principais", () => {
    expect(SHORTCUTS).toHaveLength(8);
  });
  it("todos os links do menu, atalhos e mapa do site apontam para páginas que existem", () => {
    const hrefs = [
      ...MAIN_NAV.map((i) => i.href),
      ...MOBILE_NAV.map((i) => i.href),
      ...SHORTCUTS.map((i) => i.href),
      ...SITE_MAP.flatMap((g) => g.links.map((l) => l.href)),
    ];
    expect(hrefs.filter((h) => !pageExists(h))).toEqual([]);
  });
  it("9 indicadores financeiros com chaves únicas", () => {
    expect(new Set(HOME_INDICATORS.map((i) => i.key)).size).toBe(9);
  });
});
