import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

// Rascunhos escritos pela OpenAI FALSA (e2e/mock-anthropic.mjs), sobre o contrato fictício da fixture.
test.beforeEach(async () => {
  await sql(`DELETE FROM plain_summaries`);
  await sql(`DELETE FROM ai_queries WHERE status LIKE 'summary%'`);
});
test.afterAll(async () => {
  await sql(`DELETE FROM plain_summaries`);
});

test("resumo simples: IA rascunha, número inventado é barrado, pessoa publica e retira", async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Fluxo do painel testado no desktop.");
  await page.goto("/contratos");
  await page.getByRole("link", { name: "Contrato 31/2026" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Contrato 31/2026" })).toBeVisible();
  const contractUrl = page.url();
  await expect(page.getByRole("heading", { name: "Em linguagem simples" })).toHaveCount(0);

  await signUpAdminWithMfa(page, context, "Rita Revisora");
  await page.goto("/admin/resumos");
  await expect(page.getByRole("heading", { name: "Aguardando revisão (0)" })).toBeVisible();
  await page.getByRole("button", { name: "Gerar rascunhos de Contrato" }).click();
  await expect(page.getByRole("heading", { name: /Aguardando revisão \([1-9]/ })).toBeVisible();

  const item = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "Contrato 31/2026" }),
  });
  const box = item.getByLabel(/Resumo \(até 900 caracteres\)/);
  await expect(box).toHaveValue(/Contrato para .*reforma.*, no valor de R\$\s20\.000,00\./i);

  // Revisor muda o valor: o verificador barra a publicação até corrigir.
  await box.fill("Contrato para reformar uma escola infantil, por R$ 99.000,00.");
  await item.getByRole("button", { name: /Salvar e conferir/ }).click();
  await expect(item.getByText("Número sem origem no texto oficial: 99000")).toBeVisible();

  await box.fill(
    "A prefeitura contratou a reforma de uma escola infantil. O contrato vale R$ 20.000,00.",
  );
  await item.getByRole("button", { name: /^Publicar/ }).click();
  await expect(page.getByRole("heading", { name: "Publicados recentes" })).toBeVisible();
  await expect(page.getByText(/por Rita Revisora/)).toBeVisible();

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "entityType" = 'plain_summary' ORDER BY "createdAt"`,
  );
  expect(audit.map((a) => a.action)).toEqual(
    expect.arrayContaining(["summary.generate", "summary.save", "summary.publish"]),
  );
  const usage = await sql<{ status: string; inputTokens: number }>(
    `SELECT status, "inputTokens" FROM ai_queries WHERE status LIKE 'summary%'`,
  );
  expect(usage.length).toBeGreaterThan(0);
  expect(usage.every((u) => u.status === "summary_draft" && u.inputTokens === 120)).toBe(true);

  await page.goto(contractUrl);
  const summary = page.locator("section", {
    has: page.getByRole("heading", { name: "Em linguagem simples" }),
  });
  await expect(summary).toContainText("O contrato vale R$ 20.000,00.");
  await expect(summary).toContainText("revisado pela equipe");
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Painel de uso: só números agregados.
  await page.goto("/admin/ia");
  await expect(page.getByRole("heading", { level: 1, name: "Uso da IA" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Rascunhos de resumo/ })).toBeVisible();
  await expect(page.getByText("Resumo: Contrato 31/2026")).toHaveCount(0);

  await page.goto("/admin/resumos");
  await page
    .getByRole("button", { name: /Retirar do site/ })
    .first()
    .click();
  await expect(page.getByText("Nenhum resumo publicado.")).toBeVisible();
  await page.goto(contractUrl);
  await expect(page.getByRole("heading", { name: "Em linguagem simples" })).toHaveCount(0);
});

test("cidadão não acessa o painel de resumos", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Regra de acesso testada no desktop.");
  await page.goto("/admin/resumos");
  await expect(page).toHaveURL(/\/entrar\?retorno=/);
});
