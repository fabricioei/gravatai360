import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

// Regra de IPTU FICTÍCIA (packages/database/scripts/iptu-ficticio.json), publicada pela fixture só no banco de testes.
const RULE = readFileSync(
  new URL("../../../packages/database/scripts/iptu-ficticio.json", import.meta.url),
  "utf8",
);

test("simulador de IPTU 2027 mostra faixas, comparação com 2026 e transição da LC 16/2026", async ({
  page,
}) => {
  await page.goto("/impostos/simulador");
  await page.getByLabel(/Casa ou apartamento/).check();
  await page.getByLabel("Valor venal no carnê de 2027 (R$)").fill("400.000");
  await page.getByLabel(/Valor venal no carnê de 2026/).fill("200.000");
  await page.getByRole("button", { name: "Calcular" }).click();
  const result = page.locator("section[aria-labelledby=resultado]");
  // UFM 2026 = 6,5055. Referência (regras antigas, 200 mil): 39,03 + 91,08 + 260,22 + 623,43 = 1.013,76
  await expect(result.getByText(/R\$\s1\.013,76/).first()).toBeVisible();
  // Integral (novas, 400 mil): 26,02 + 52,04 + 130,11 + 312,26 + 767,30 = 1.287,73; aumento 273,97
  await expect(result.getByText(/R\$\s1\.287,73/).first()).toBeVisible();
  const transition = page.getByRole("region", { name: "Transição até 2030" });
  await expect(transition.getByRole("row", { name: /^2027/ })).toContainText("1.082,25");
  await expect(transition.getByRole("row", { name: /^2030/ })).toContainText("1.287,73");
  await expect(page.getByRole("link", { name: /Lei Complementar nº 16\/2026/ })).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);

  await page.goto("/impostos/simulador?tipo=residencial&valor=abc");
  await expect(
    page.getByRole("alert").filter({ hasText: "Não entendi o valor venal" }),
  ).toBeVisible();
});

test("páginas de IPTU, ITBI, ISS e o que muda trazem a lei e passam no axe", async ({ page }) => {
  await page.goto("/impostos/itbi?valor=300.000&financiado=200.000");
  await expect(page.getByText(/R\$\s4\.000,00/).first()).toBeVisible();
  await page.goto("/impostos/iptu/o-que-muda");
  await expect(page.getByRole("heading", { name: /O que muda no IPTU/ })).toBeVisible();
  for (const path of [
    "/impostos",
    "/impostos/iptu",
    "/impostos/iptu/o-que-muda",
    "/impostos/itbi",
    "/impostos/iss",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("link", { name: /Código Tributário|Lei Complementar nº 16/ }).first(),
    ).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations,
      `${path}: ${results.violations.map((v) => v.id).join(", ")}`,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
      path,
    ).toBe(false);
  }
});

test("simulador pela planta de valores publicada mostra cada etapa e a base legal", async ({
  page,
}) => {
  await page.goto("/impostos/simulador/planta");
  await page.getByLabel("Uso do imóvel").selectOption("RESIDENTIAL");
  await page.getByLabel("Zona (planta de valores)").selectOption("z1");
  await page.getByLabel("Área do terreno (m²)").fill("300");
  await page.getByLabel("Área construída (m²)").fill("80,5");
  await page.getByLabel("Padrão da construção").selectOption("medio");
  await page.getByLabel("Terreno de esquina").selectOption("sim");
  await page.getByLabel(/IPTU do ano anterior/).fill("700,00");
  await page.getByRole("button", { name: "Calcular" }).click();
  // terreno 33.000 + construção 80.500 = 113.500 × 0,8% = 908,00
  const result = page.locator("section[aria-labelledby=resultado]");
  await expect(result.getByText(/R\$\s908,00/).first()).toBeVisible();
  await expect(result.getByText(/Valor venal do imóvel/)).toBeVisible();
  await expect(result.getByText(/R\$\s113\.500,00/).first()).toBeVisible();
  await expect(result.getByText(/\+R\$\s208,00/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Base legal: Lei fictícia/ })).toHaveAttribute(
    "href",
    "https://example.org/e2e/lei-iptu",
  );
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);

  await page.goto("/impostos/simulador/planta?uso=RESIDENTIAL&zona=z1&terreno=abc");
  await expect(
    page.getByRole("alert").filter({ hasText: "Área do terreno inválida" }),
  ).toBeVisible();
});

test("página do IPTU mostra alíquotas e planta de valores publicadas", async ({ page }) => {
  await page.goto("/impostos");
  await page.getByRole("link", { name: /^IPTU Quem tem casa/ }).click();
  await expect(page.getByRole("heading", { name: "Exercício 2026" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Zona fictícia 2/ })).toContainText("250,00");
  await expect(page.getByText("Desconto para pagamento à vista: 10%.")).toBeVisible();
});

test("editor cadastra regra, ela só vale depois de publicada, com auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/impostos");
  const rule = { ...JSON.parse(RULE), name: `Regra fictícia ${Date.now()}` };
  await page.getByLabel(/Arquivo JSON da regra/).setInputFiles({
    name: "iptu.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(rule)),
  });
  await page.getByRole("button", { name: "Validar e cadastrar" }).click();
  await expect(page.getByText(/cadastrada\. Revise e publique/)).toBeVisible();
  const [row] = await sql<{ id: string; status: string }>(
    `SELECT id, status FROM tax_rules WHERE name = $1`,
    [rule.name],
  );
  expect(row!.status).toBe("AWAITING_REVIEW");
  await page
    .getByRole("button", { name: new RegExp(`Publicar IPTU 2026 v\\d+`) })
    .first()
    .click();
  await expect
    .poll(
      async () =>
        (await sql<{ status: string }>(`SELECT status FROM tax_rules WHERE id = $1`, [row!.id]))[0]!
          .status,
    )
    .toBe("PUBLISHED");
  const published = await sql(
    `SELECT 1 FROM tax_rules WHERE status = 'PUBLISHED' AND "fiscalYear" = 2026`,
  );
  expect(published).toHaveLength(1);
  const audit = await sql(
    `SELECT action FROM audit_logs WHERE "entityId" = $1 ORDER BY "createdAt"`,
    [row!.id],
  );
  expect(audit.map((a) => (a as { action: string }).action)).toEqual([
    "tax_rule.import",
    "tax_rule.status.published",
  ]);

  // Regra inválida é recusada com explicação
  await page.getByLabel(/Arquivo JSON da regra/).setInputFiles({
    name: "ruim.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...rule, legalBasisUrl: "http://inseguro" })),
  });
  await page.getByRole("button", { name: "Validar e cadastrar" }).click();
  await expect(page.getByText("A regra tem problemas.")).toBeVisible();
  await expect(page.getByText("legalBasisUrl", { exact: true })).toBeVisible();
});

test("busca por rua mostra o preço do m² da nova planta, com a lei", async ({ page }) => {
  await page.goto("/impostos/iptu/planta");
  await page.getByLabel(/Nome da rua/).fill("julio verne");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("heading", { name: "Rua Júlio Verne" })).toBeVisible();
  await expect(page.getByText("Parque Res. Sao Vicente", { exact: true })).toBeVisible();
  await expect(page.getByText("108,2161").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Lei Complementar nº 16/ }).first()).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations, results.violations.map((v) => v.id).join(", ")).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);

  await page.goto("/impostos/iptu/planta?rua=zzzz-nao-existe");
  await expect(page.getByText(/Nenhuma rua com/)).toBeVisible();
});
