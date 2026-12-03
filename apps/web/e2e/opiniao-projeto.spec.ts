import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp, sql, uniqueEmail } from "./helpers";

// "Qual é a sua opinião?" no PL 10/2026 fictício da fixture.
async function projectUrl() {
  const [row] = await sql<{ id: string }>(
    `SELECT id FROM legislative_projects WHERE "externalId" = 'e2e-pl-10-2026'`,
  );
  return `/projetos-de-lei/${row!.id}`;
}

test.beforeEach(async () => {
  await sql(`DELETE FROM bill_opinions`);
  await sql(`DELETE FROM comments WHERE "targetType" = 'bill'`);
});

test("sem conta: vê o aviso e o convite para entrar, sem botões de voto", async ({ page }) => {
  await page.goto(await projectUrl());
  const box = page.locator("#opiniao");
  await expect(box.getByRole("heading", { name: "Qual é a sua opinião?" })).toBeVisible();
  await expect(box).toContainText("Não é pesquisa eleitoral nem amostra estatística");
  await expect(box.getByRole("button", { name: "Sou a favor" })).toHaveCount(0);
  await expect(box.getByRole("link", { name: "Entre na sua conta" })).toBeVisible();
});

test("morador opina uma vez, troca, retira e comenta com moderação", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Fluxo com conta testado no desktop.");
  const url = await projectUrl();
  await signUp(page, "Marta Moradora", uniqueEmail("opiniao"));
  await page.goto(url);
  const box = page.locator("#opiniao");
  await box.getByRole("button", { name: "Sou a favor" }).click();
  await expect(box.getByRole("button", { name: "Sou a favor" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(box).toContainText("1 pessoa opinou");
  // Trocar não duplica.
  await box.getByRole("button", { name: "Preciso de mais informações" }).click();
  await expect(box.getByRole("button", { name: "Preciso de mais informações" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(box).toContainText("1 pessoa opinou");
  const rows = await sql<{ option: string }>(`SELECT option FROM bill_opinions`);
  expect(rows).toEqual([{ option: "NEED_INFO" }]);
  // Tocar de novo retira.
  await box.getByRole("button", { name: "Preciso de mais informações" }).click();
  await expect(box).toContainText("Ninguém opinou ainda.");

  // O placar oficial não muda com a opinião dos moradores.
  await expect(
    page.locator("section", { has: page.getByRole("heading", { name: "Placar oficial" }) }),
  ).toContainText("Resultado: Aprovado");

  await page
    .getByLabel("Seu comentário")
    .fill("Gostaria de saber quais praças vão receber a iluminação.");
  await page.getByRole("button", { name: /Comentar|Enviar/ }).click();
  await expect(page.getByText("aguardando moderação (só você vê)")).toBeVisible();
  const mod = await sql<{ reason: string }>(
    `SELECT m.reason FROM moderation_queue m JOIN comments c ON c.id = m."targetId" WHERE c."targetType" = 'bill'`,
  );
  expect(mod).toHaveLength(1);

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});
