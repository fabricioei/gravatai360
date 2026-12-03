import { createHmac } from "node:crypto";
import pg from "pg";
import { expect, type BrowserContext, type Page } from "@playwright/test";

export const DB =
  process.env.TEST_DATABASE_URL ??
  "postgresql://gravatai:gravatai_dev@localhost:5432/gravatai360_test";

export async function sql<T = unknown>(query: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(query, params)).rows as T[];
  } finally {
    await client.end();
  }
}

export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@e2e.invalid`;
}

export async function signUp(
  page: Page,
  name: string,
  email: string,
  password = "senha-segura-123",
) {
  await page.goto("/cadastrar");
  await page.getByLabel("Nome de exibição").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL("**/perfil");
}

/** TOTP RFC 6238 (SHA-1, 30s, 6 dígitos) — gera o código como um aplicativo autenticador. */
export function totp(secretBase32: string, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secretBase32.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const bytes = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const h = createHmac("sha1", bytes).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  const code = ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
  return code;
}

/** Cria conta, concede ADMIN no banco de testes, ativa MFA e faz novo login com 2º fator. */
export async function signUpAdminWithMfa(page: Page, context: BrowserContext, name = "Ana Admin") {
  const email = uniqueEmail("admin");
  await signUp(page, name, email);
  await sql(
    `INSERT INTO user_roles ("userId","roleKey") SELECT id, 'ADMIN' FROM users WHERE email = $1`,
    [email],
  );
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/perfil\/seguranca\?mfa=obrigatorio/);
  await page.getByLabel("Confirme sua senha para ativar").fill("senha-segura-123");
  await page.getByRole("button", { name: "Ativar verificação em duas etapas" }).click();
  const secret = (await page.locator("code").first().textContent())!.trim();
  await page.getByLabel("Código de 6 dígitos").fill(totp(secret));
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Verificação em duas etapas ativa")).toBeVisible();

  await context.clearCookies();
  await page.goto("/entrar?retorno=/admin");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-segura-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/entrar\/verificacao/);
  await page.getByLabel("Código de verificação").fill(totp(secret));
  await page.getByRole("button", { name: "Verificar" }).click();
  await page.waitForURL(/\/admin$/);
  return { email, secret };
}

/** Último e-mail gravado pelo site (MAIL_OUTBOX_DIR no playwright.config.ts) para um destinatário. */
export async function lastMailTo(to: string): Promise<{ subject: string; text: string } | null> {
  const { readdir, readFile } = await import("node:fs/promises");
  const dir = ".e2e-outbox";
  const files = (await readdir(dir).catch(() => [] as string[])).sort().reverse();
  for (const f of files) {
    const mail = JSON.parse(await readFile(`${dir}/${f}`, "utf8")) as {
      to: string;
      subject: string;
      text: string;
    };
    if (mail.to === to) return mail;
  }
  return null;
}
