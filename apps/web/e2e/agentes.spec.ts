import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

test("administrador liga e desliga uma tarefa de coleta, com auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/agentes");
  // Tarefas criadas pelo seed, todas desligadas
  for (const name of ["pncp.contratacoes", "pncp.contratos", "siconfi.rreo"]) {
    await expect(page.getByRole("rowheader", { name: new RegExp(`${name}$`) })).toBeVisible();
  }
  const [job] = await sql<{ id: string; enabled: boolean }>(
    `SELECT id, enabled FROM collection_jobs WHERE name = 'siconfi.rreo'`,
  );
  expect(job!.enabled).toBe(false);

  await page.getByRole("button", { name: "Ligar siconfi.rreo" }).click();
  await expect(page.getByRole("button", { name: "Desligar siconfi.rreo" })).toBeVisible();
  await page.getByRole("button", { name: "Desligar siconfi.rreo" }).click();
  await expect(page.getByRole("button", { name: "Ligar siconfi.rreo" })).toBeVisible();

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "entityId" = $1 ORDER BY "createdAt"`,
    [job!.id],
  );
  expect(audit.map((a) => a.action).slice(-2)).toEqual(["agent.enable", "agent.disable"]);
});
