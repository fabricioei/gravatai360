import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp, sql, uniqueEmail } from "./helpers";

const PASSWORD = "senha-segura-123";

test("cidadão baixa os próprios dados e exclui a conta", async ({ page }) => {
  const email = uniqueEmail("lgpd");
  await signUp(page, "Joana Teste", email, PASSWORD);

  // IP da sessão gravado só como hash
  const [session] = await sql<{ ipAddress: string | null }>(
    `SELECT s."ipAddress" FROM sessions s JOIN users u ON u.id = s."userId" WHERE u.email = $1`,
    [email],
  );
  expect(session?.ipAddress ?? "").not.toMatch(/^(127\.|::1|::ffff)/);

  await page.getByRole("link", { name: "Seus dados" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Seus dados" })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
  const scrollX = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(scrollX).toBeLessThanOrEqual(0);

  // Exportação: arquivo JSON com a conta, sem segredo
  const res = await page.request.get("/api/conta/exportar");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("gravatai360-meus-dados-");
  const data = await res.json();
  expect(data.conta.email).toBe(email);
  expect(JSON.stringify(data)).not.toContain("scrypt");

  // Confirmação errada e senha errada não excluem
  await page.getByLabel("Sua senha").fill(PASSWORD);
  await page.getByLabel(/Para confirmar, digite/).fill("talvez");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Digite EXCLUIR" })).toBeVisible();
  await page.getByLabel("Sua senha").fill("senha-errada-000");
  await page.getByLabel(/Para confirmar, digite/).fill("EXCLUIR");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Senha incorreta" })).toBeVisible();

  await page.getByLabel("Sua senha").fill(PASSWORD);
  await page.getByLabel(/Para confirmar, digite/).fill("excluir");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await page.waitForURL("**/conta-excluida");
  await expect(page.getByRole("heading", { name: "Sua conta foi excluída" })).toBeVisible();

  const users = await sql(`SELECT 1 FROM users WHERE email = $1`, [email]);
  expect(users).toHaveLength(0);

  // Sem sessão: o perfil pede login, e a senha antiga não entra mais
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/entrar/);
  expect((await page.request.get("/api/conta/exportar")).status()).toBe(401);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText(
    /incorretos|Muitas tentativas/,
  );
});
