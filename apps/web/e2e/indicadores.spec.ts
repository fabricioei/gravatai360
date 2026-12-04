import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// DCA, RREO e RGF fictícios carregados pela fixture (só no banco de testes).

test("ISS mostra a arrecadação por ano com fonte e sem inventar alíquotas", async ({ page }) => {
  await page.goto("/impostos/iss");
  const table = page.getByRole("region", { name: "Arrecadação do ISS por ano" });
  const y2025 = table.getByRole("row", { name: /^2025/ });
  await expect(y2025).toContainText("R$ 910.000,50");
  await expect(y2025).toContainText("R$ 1.200,00");
  await expect(y2025.getByRole("link", { name: /DCA 2025/ })).toHaveAttribute(
    "href",
    "https://example.org/e2e/dca/2025",
  );
  await expect(table.getByRole("row", { name: /^2024/ })).toContainText("R$ 850.000,00");
  await expect(page.getByRole("region", { name: "Alíquotas do ISS por item" })).toContainText(
    "3,5%",
  );
  await page.goto("/impostos");
  const card = page.getByRole("link", { name: /^ISS Quem presta serviço/ });
  await expect(card).toContainText("1% a 5%");
});

test("indicadores mostram a série anual com fonte e traço onde falta dado", async ({ page }) => {
  await page.goto("/indicadores");
  const table = page.getByRole("region", { name: "Indicadores por ano" });
  await expect(table.getByRole("columnheader", { name: "2025" })).toBeVisible();
  const iss = table.getByRole("row", { name: /^ISS/ });
  await expect(iss).toContainText("R$ 910.000,50");
  await expect(iss).toContainText("R$ 850.000,00");
  // 2024 não tem ITBI na DCA: traço, não zero
  const itbi = table.getByRole("row", { name: /^ITBI/ });
  await expect(itbi).toContainText("R$ 330.000,00");
  await expect(itbi).toContainText("—");
  // Receita por habitante = 5.000.000 ÷ 1.000 (cálculo do portal, rotulado)
  await expect(table.getByRole("row", { name: /^Receita por habitante/ })).toContainText(
    "R$ 5.000,00",
  );
  await expect(table.getByRole("link", { name: /DCA Anexo I-C/ }).first()).toBeVisible();
});

test("ISS e indicadores sem violações de acessibilidade e sem rolagem horizontal", async ({
  page,
}) => {
  for (const path of ["/impostos/iss", "/indicadores"]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations,
      `${path}: ${results.violations.map((v) => v.id).join(", ")}`,
    ).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(false);
  }
});
