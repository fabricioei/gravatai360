import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

// Leis, decretos, projeto e votação fictícios carregados pela fixture (só no banco de testes).

test.describe("política, legislação e atualizações", () => {
  test("legislação mostra vigência pelas datas oficiais e esconde o que não foi revisado", async ({
    page,
  }) => {
    await page.goto("/legislacao");
    await expect(page.getByText("2 leis")).toBeVisible();
    const inForce = page.getByRole("listitem").filter({ hasText: "Lei Ordinária nº 9001/2026" });
    await expect(inForce.getByText("Em vigor")).toBeVisible();
    await expect(inForce.getByText(/Vigência desde: 21 de março de 2026/)).toBeVisible();
    await expect(
      inForce.getByRole("link", { name: "Projeto de origem: PL 10/2026" }),
    ).toBeVisible();
    await expect(inForce.getByRole("link", { name: /Texto oficial/ })).toHaveAttribute(
      "href",
      "https://example.org/e2e/lei-9001.pdf",
    );
    const revoked = page.getByRole("listitem").filter({ hasText: "Lei Complementar nº 501/2020" });
    await expect(revoked.getByText("Revogada", { exact: true })).toBeVisible();
    await expect(page.getByText(/9002/)).toHaveCount(0); // ainda em revisão

    await page.getByLabel("Ano").selectOption("2020");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/ano=2020/);
    await expect(page.getByText("1 lei", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: /^Decretos/ }).click();
    await expect(page).toHaveURL(/tipo=decretos/);
    await expect(page.getByRole("heading", { name: "Decreto nº 8.123/2026" })).toBeVisible();
  });

  test("política reúne projetos, votações e leis publicados", async ({ page }) => {
    await page.goto("/politica");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Prefeito, vereadores e Câmara",
    );
    const counts = page.locator("dl").first();
    await expect(counts.getByText("Vereadores em exercício")).toBeVisible();
    await expect(counts.getByRole("link", { name: "2" }).first()).toBeVisible();
    await expect(
      page.locator(`section[aria-labelledby="votacoes"]`).getByRole("link", { name: "PL 10/2026" }),
    ).toBeVisible();
    await expect(page.getByText("Lei Ordinária nº 9001/2026")).toBeVisible();
    // Sem prefeito publicado: aviso honesto, sem inventar
    await expect(page.getByText(/Ainda não publicado/).first()).toBeVisible();
  });

  test("ranking de atividade destaca o mais ativo, lista todos e explica o cálculo", async ({
    page,
  }) => {
    await page.goto("/politica");
    const ranking = page.locator("section#ranking");
    await expect(
      ranking.getByRole("heading", { name: /Quem mais trabalha no plenário/ }),
    ).toBeVisible();
    await expect(ranking.getByText(/Mais ativo/).first()).toBeVisible();
    const rows = ranking.getByRole("list", { name: "Ranking de atividade" }).getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("1º");
    // Sem rótulo pejorativo para quem fica no fim: só a posição e os números.
    await expect(ranking.getByText(/menos ativo|pior/i)).toHaveCount(0);
    await expect(ranking.getByRole("heading", { name: "Como calculamos" })).toBeVisible();
    await ranking.getByRole("link", { name: "Presença", exact: true }).click();
    await expect(page).toHaveURL(/atividade=presenca/);
    await expect(
      page.locator("section#ranking").getByRole("link", { name: "Presença", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    const axe = await new AxeBuilder({ page }).include("section#ranking").analyze();
    expect(axe.violations).toEqual([]);
  });

  test("central de atualizações lista atos com data e fonte, e filtra por tipo", async ({
    page,
  }) => {
    await page.goto("/noticias");
    await expect(page.getByRole("heading", { name: "Lei Ordinária nº 9001/2026" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Decreto nº 8.123/2026" })).toBeVisible();
    await expect(page.getByText(/Votação na Câmara/).first()).toBeVisible();
    await expect(page.getByText(/Projeto apresentado/).first()).toBeVisible();
    await expect(page.getByText(/9002/)).toHaveCount(0);

    await page.getByRole("link", { name: "Contas públicas" }).click();
    await expect(page).toHaveURL(/tipo=financas/);
    await expect(page.getByRole("heading", { name: "Lei Ordinária nº 9001/2026" })).toHaveCount(0);
  });

  test("sem violações de acessibilidade e sem rolagem horizontal", async ({ page }) => {
    for (const path of ["/legislacao", "/legislacao?tipo=decretos", "/politica", "/noticias"]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations,
        `${path}: ${results.violations.map((v) => v.id).join(", ")}`,
      ).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, path).toBe(false);
    }
  });
});

test("editor importa e publica um decreto com auditoria", async ({ page, context }) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  const n = `${Date.now()}`.slice(-7);
  const file = {
    format: "g360.legislativo/v1",
    source: {
      description: `Lote E2E ${n}`,
      url: "https://example.org/e2e",
      retrievedAt: "2026-12-01",
    },
    decrees: [
      {
        number: `E2E-${n}`,
        year: 2026,
        summary: `Decreto fictício ${n}`,
        publishedAt: "2026-11-30",
        officialUrl: "https://example.org/e2e/decreto.pdf",
      },
    ],
  };
  await page.goto("/admin/importacao");
  await page.getByLabel(/Arquivo JSON/).setInputFiles({
    name: "decreto.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.getByRole("button", { name: "1. Simular" }).click();
  await expect(page.getByText("Resultado da simulação")).toBeVisible();
  await page.getByRole("button", { name: "2. Aplicar importação" }).click();
  await expect(page.getByText("Gravado e auditado")).toBeVisible();

  await page.goto(`/legislacao?tipo=decretos&q=E2E-${n}`);
  await expect(page.getByText("Nada encontrado com esses filtros.")).toBeVisible();

  await page.goto("/admin/leis?status=AWAITING_REVIEW");
  await page.getByRole("button", { name: `Publicar Decreto nº E2E-${n}/2026` }).click();
  await expect(page.getByText(`Decreto fictício ${n}`)).toHaveCount(0); // saiu do filtro

  const [row] = await sql<{ id: string }>(
    `SELECT id FROM decrees WHERE number = $1 AND status = 'PUBLISHED'`,
    [`E2E-${n}`],
  );
  expect(row).toBeTruthy();
  expect(
    await sql(
      `SELECT 1 FROM audit_logs WHERE action = 'decree.status.published' AND "entityId" = $1`,
      [row!.id],
    ),
  ).toHaveLength(1);
  await page.goto(`/legislacao?tipo=decretos&q=E2E-${n}`);
  await expect(page.getByText(`Decreto fictício ${n}`)).toBeVisible();
});
