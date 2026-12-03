import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { lastMailTo, signUp, uniqueEmail } from "./helpers";

test("esqueci minha senha: link por e-mail, uso único, senha antiga deixa de valer", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("senha");
  await signUp(page, "Paulo Teste", email, "senha-antiga-123");
  await context.clearCookies();

  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Esqueci minha senha" })).toBeVisible();
  const a11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(a11y.violations.map((v) => v.id)).toEqual([]);

  // E-mail sem conta: mesma resposta, nenhum e-mail
  const nobody = uniqueEmail("ninguem");
  await page.getByLabel("E-mail da conta").fill(nobody);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("status")).toContainText("Se houver uma conta com este e-mail");
  expect(await lastMailTo(nobody)).toBeNull();

  await page.reload();
  await page.getByLabel("E-mail da conta").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("status")).toContainText("Se houver uma conta com este e-mail");
  await expect.poll(() => lastMailTo(email)).not.toBeNull();
  const mail = (await lastMailTo(email))!;
  expect(mail.subject).toBe("Troque sua senha do Gravataí360");
  const url = mail.text.match(/https?:\/\/\S+/)![0];

  await page.goto(url);
  await expect(page).toHaveURL(/\/entrar\/nova-senha\?token=/);
  await page.getByLabel("Nova senha", { exact: true }).fill("senha-nova-456789");
  await page.getByLabel("Repita a nova senha").fill("outra-coisa-000");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "não são iguais" })).toBeVisible();
  // O formulário limpa as senhas depois de um erro: preenche de novo.
  await page.getByLabel("Nova senha", { exact: true }).fill("senha-nova-456789");
  await page.getByLabel("Repita a nova senha").fill("senha-nova-456789");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await page.waitForURL(/\/entrar\?senha=trocada/);
  await expect(page.getByRole("status")).toContainText("Senha trocada");

  // Link já usado não serve de novo
  await page.goto(url);
  await expect(page.getByRole("alert")).toContainText("venceu ou já foi usado");

  // Senha antiga não entra; a nova entra
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-antiga-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText("incorretos");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-nova-456789");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/perfil");
});
