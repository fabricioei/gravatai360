import { expect, test } from "@playwright/test";
import { signUp, sql, totp, uniqueEmail } from "./helpers";

test.describe.configure({ mode: "serial" });

test("cidadão se cadastra, recebe só o papel Cidadão e não acessa o painel", async ({ page }) => {
  const email = uniqueEmail("cidadao");
  await signUp(page, "Maria Cidadã", email);
  await expect(page.getByRole("heading", { name: "Olá, Maria" })).toBeVisible();
  await expect(page.getByText("Cidadão", { exact: true })).toBeVisible();
  const roles = await sql<{ roleKey: string }>(
    `SELECT ur."roleKey" FROM user_roles ur JOIN users u ON u.id = ur."userId" WHERE u.email = $1`,
    [email],
  );
  expect(roles.map((r) => r.roleKey)).toEqual(["CITIZEN"]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/acesso-negado$/);
  const ev = await sql(
    `SELECT 1 FROM security_events se JOIN users u ON u.id = se."userId" WHERE u.email = $1 AND se.kind = 'permission_denied'`,
    [email],
  );
  expect(ev.length).toBeGreaterThan(0);
});

test("visitante anônimo é levado ao login ao abrir o painel", async ({ page }) => {
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/entrar\?retorno=%2Fadmin/);
});

test("senha errada não autentica", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("ninguem@e2e.invalid");
  await page.getByLabel("Senha").fill("senha-incorreta-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText(
    /incorretos|Muitas tentativas/,
  );
});

test("administrador precisa ativar MFA, depois concede papel com registro em auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  const adminEmail = uniqueEmail("admin");
  await signUp(page, "Ana Admin", adminEmail);
  await sql(
    `INSERT INTO user_roles ("userId","roleKey") SELECT id, 'ADMIN' FROM users WHERE email = $1`,
    [adminEmail],
  );

  // Sem MFA → redirecionado para ativar
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/perfil\/seguranca\?mfa=obrigatorio/);
  await page.getByLabel("Confirme sua senha para ativar").fill("senha-segura-123");
  await page.getByRole("button", { name: "Ativar verificação em duas etapas" }).click();
  const secret = (await page.locator("code").first().textContent())!.trim();
  await page.getByLabel("Código de 6 dígitos").fill(totp(secret));
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Verificação em duas etapas ativa")).toBeVisible();

  // Novo login exige o segundo fator
  await context.clearCookies();
  await page.goto("/entrar?retorno=/admin");
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByLabel("Senha").fill("senha-segura-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/entrar\/verificacao/);
  await page.getByLabel("Código de verificação").fill(totp(secret));
  await page.getByRole("button", { name: "Verificar" }).click();
  await page.waitForURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();

  // Concede papel Editor a um cidadão e verifica auditoria
  const citizen = uniqueEmail("editor");
  await sql(
    `INSERT INTO users (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, 'Eduardo', $1, false, now(), now())`,
    [citizen],
  );
  await page.goto(`/admin/usuarios?q=${encodeURIComponent(citizen)}`);
  const row = page.getByRole("row", { name: new RegExp(citizen.replace(/[.+]/g, "\\$&")) });
  await row.getByLabel("Papel").selectOption("EDITOR");
  await row.getByRole("button", { name: "Conceder" }).click();
  await expect(row.getByRole("listitem").filter({ hasText: "Editor" })).toBeVisible();
  // ADMIN não pode conceder ADMIN
  await expect(row.getByLabel("Papel").locator("option[value=ADMIN]")).toHaveCount(0);
  const audit = await sql(
    `SELECT 1 FROM audit_logs a JOIN users u ON u.id = a."entityId" WHERE u.email = $1 AND a.action = 'user.role.grant'`,
    [citizen],
  );
  expect(audit.length).toBe(1);
});
