import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

test.beforeEach(({ page }) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
});

test("módulos do painel abrem, sem segredos e sem violações de acessibilidade", async ({
  page,
  context,
}) => {
  await signUpAdminWithMfa(page, context);
  for (const [path, heading] of [
    ["/admin/backup", "Backup"],
    ["/admin/configuracoes", "Configurações"],
    ["/admin/notificacoes", "Notificações"],
    ["/admin/documentos", "Documentos"],
    ["/admin/licitacoes", "Licitações e contratos"],
    ["/admin/lancamento", "Pronto para lançar?"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations,
      `${path}: ${results.violations.map((v) => v.id).join(", ")}`,
    ).toEqual([]);
  }
  // Pronto para lançar: ambiente de teste não está pronto e diz o que falta
  await page.goto("/admin/lancamento");
  await expect(page.getByRole("status")).toContainText("bloqueiam o lançamento");
  await expect(page.getByText("Endereço do site com HTTPS")).toBeVisible();
  await expect(page.getByText("Cópia do backup fora do VPS")).toBeVisible();

  // Nenhum "em breve" sobra no menu do painel
  await expect(page.getByText("em breve")).toHaveCount(0);

  // Configurações: segredos aparecem só como "Configurado"
  await page.goto("/admin/configuracoes");
  const secret = process.env.BETTER_AUTH_SECRET;
  if (secret) await expect(page.getByText(secret)).toHaveCount(0);
  await expect(
    page.getByRole("definition").filter({ hasText: "Configurado" }).first(),
  ).toBeVisible();

  // Documentos: os coletados pela fixture aparecem com a fonte
  await page.goto("/admin/documentos?q=DCA");
  await expect(page.getByText("DCA 2025 — DCA-Anexo I-C (fictício)")).toBeVisible();
});

test("editor tira uma licitação do ar e publica de novo, com auditoria", async ({
  page,
  context,
}) => {
  await signUpAdminWithMfa(page, context);
  const id = `e2eadm${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const object = `Objeto fictício de revisão ${id}`;
  await sql(
    `INSERT INTO procurements (id, "municipalityId", "sourceId", "externalId", modality, object,
       "sourceUrl", "contentHash", editorial, origin, "publishedAt", "updatedAt")
     SELECT $1, "municipalityId", "sourceId", $1, modality, $2, "sourceUrl", $1, 'VALIDATED', origin,
       now(), now()
     FROM procurements
     WHERE "municipalityId" = (SELECT id FROM municipalities WHERE slug = 'gravatai') LIMIT 1`,
    [id, object],
  );
  expect((await page.request.get(`/licitacoes/${id}`)).status()).toBe(200);

  await page.goto(`/admin/licitacoes?q=${encodeURIComponent(id)}`);
  const item = page.getByRole("listitem").filter({ hasText: object });
  await item.getByRole("button", { name: /^Devolver para revisão/ }).click();
  await expect(item.getByText("Aguardando revisão humana")).toBeVisible();
  expect((await page.request.get(`/licitacoes/${id}`)).status()).toBe(404);

  await item.getByRole("button", { name: /^Publicar/ }).click();
  await expect(item.getByText("Publicado")).toBeVisible();
  expect((await page.request.get(`/licitacoes/${id}`)).status()).toBe(200);
  const audit = await sql(
    `SELECT action FROM audit_logs WHERE "entityId" = $1 ORDER BY "createdAt"`,
    [id],
  );
  expect(audit).toEqual([
    { action: "procurement.editorial.awaiting_review" },
    { action: "procurement.editorial.published" },
  ]);
  await sql(`DELETE FROM procurements WHERE id = $1`, [id]);
});
