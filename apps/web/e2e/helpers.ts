import { createHmac } from "node:crypto";
import pg from "pg";
import type { Page } from "@playwright/test";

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
