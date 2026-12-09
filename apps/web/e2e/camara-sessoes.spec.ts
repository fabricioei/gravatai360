import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Sessões fictícias da fixture: 10/03/2026 (PL 10/2026 com 1 a 1, os dois presentes)
// e 17/03/2026 (sem votação, os dois ausentes, só um com justificativa).

test.describe("o que a Câmara decidiu, sessão a sessão", () => {
  test("lista os dias de sessão e abre a página do dia", async ({ page }) => {
    await page.goto("/camara/sessoes");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("sessão a sessão");
    await expect(page.getByRole("link", { name: /17 de março de 2026/ })).toBeVisible();
    await page.getByRole("link", { name: /10 de março de 2026/ }).click();
    await expect(page).toHaveURL(/\/camara\/sessoes\/2026-03-10$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("10 de março");
  });

  test("dia com votação dividida mostra quem votou de cada lado", async ({ page }) => {
    await page.goto("/camara/sessoes/2026-03-10");
    const divided = page.locator("#divididas");
    await expect(divided.getByRole("link", { name: "PL 10/2026" })).toHaveAttribute(
      "href",
      "/projetos-de-lei/pl-10-2026#votacoes",
    );
    await expect(divided.getByText("A favor (1)")).toBeVisible();
    await expect(divided.getByText("Contra (1)")).toBeVisible();
    await expect(divided.getByRole("link", { name: "Vereadora Teste Alfa" })).toBeVisible();
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/camara\/sessoes\/2026-03-10\/imagem\?formato=og$/,
    );
    await expect(page.getByRole("button", { name: "Compartilhar" })).toBeVisible();
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations).toEqual([]);
  });

  test("dia sem votação mostra ausências e a justificativa", async ({ page }) => {
    await page.goto("/camara/sessoes/2026-03-17");
    await expect(page.getByText("Nenhuma votação nominal publicada para este dia.")).toBeVisible();
    const presence = page.locator("#presenca");
    await expect(presence.getByText("Ausentes (2)")).toBeVisible();
    await expect(presence.getByText(/justificada: Ausência justificada/)).toBeVisible();
    await expect(presence.getByText(/sem justificativa registrada/)).toBeVisible();
  });

  test("imagem de prévia e datas inválidas", async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Rota de imagem testada uma vez.");
    const res = await request.get("/camara/sessoes/2026-03-10/imagem?formato=og");
    expect(res.status()).toBe(200);
    expect((await request.get("/camara/sessoes/2026-03-11")).status()).toBe(404);
    expect((await request.get("/camara/sessoes/ontem")).status()).toBe(404);
    expect((await request.get("/camara/sessoes/2026-03-11/imagem")).status()).toBe(404);
  });
});
