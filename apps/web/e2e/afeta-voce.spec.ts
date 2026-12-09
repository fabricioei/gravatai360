import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

// "Como isto afeta você" na página das matérias fictícias da fixture (PL 10/2026 e Requerimento 11/2026).
test.beforeEach(async () => {
  await sql(`DELETE FROM plain_summaries WHERE kind = 'billImpact'`);
});
test.afterAll(async () => {
  await sql(`DELETE FROM plain_summaries WHERE kind = 'billImpact'`);
});

async function openProject(page: import("@playwright/test").Page, externalId: string) {
  const [row] = await sql<{ id: string }>(
    `SELECT id FROM legislative_projects WHERE "externalId" = $1`,
    [externalId],
  );
  await page.goto(`/projetos-de-lei/${row!.id}`);
  return page.locator("section", {
    has: page.getByRole("heading", { name: "Entenda em 30 segundos" }),
  });
}

test("requerimento explica que não muda regras e liga ao projeto citado", async ({ page }) => {
  const box = await openProject(page, "e2e-req-11-2026");
  await expect(page.getByText(/^Câmara › Requerimento$/)).toBeVisible();
  await expect(box).toContainText("Não cria lei nem muda regras");
  await expect(page.locator("#o-que-muda")).toContainText("Não cria lei nem muda regras");
  await expect(box).toContainText("está no projeto citado abaixo");
  await expect(box).toContainText("Não há votação de lei");
  await box.getByRole("link", { name: "PL 10/2026" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "PL 10/2026" })).toBeVisible();
  await expect(page).toHaveTitle(/PL 10\/2026/);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test("projeto de lei: situação sempre, efeito só depois da revisão humana", async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Fluxo do painel testado no desktop.");
  let box = await openProject(page, "e2e-pl-10-2026");
  const url = page.url();
  await expect(box).toContainText("É uma proposta de lei");
  await expect(box).toContainText("Foi aprovado pela Câmara, mas ainda não está valendo");
  await expect(page.getByText("O que pode mudar, se virar lei?")).toHaveCount(0);
  await expect(page.locator("#o-que-muda")).toContainText("ainda está sendo revisada");
  await expect(box).toContainText("Seguir para as etapas finais");

  await signUpAdminWithMfa(page, context, "Rui Revisor");
  await page.goto("/admin/resumos");
  await page.getByRole("button", { name: "Gerar rascunhos de O que muda para você" }).click();
  const item = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "PL 10/2026" }),
  });
  const field = item.getByLabel(/O que muda para você: um ponto por linha/);
  await expect(field).toHaveValue(/Se virar lei, muda o seguinte: projeto fictício/);
  // Requerimento não entra: não muda regras.
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: "Requerimento 11/2026" }) }),
  ).toHaveCount(0);

  // Número que não está na ementa é barrado.
  await field.fill("Se virar lei, as praças terão 40 postes novos.");
  await item.getByRole("button", { name: /Salvar e conferir/ }).click();
  await expect(item.getByText("Número sem origem no texto oficial: 40")).toBeVisible();
  await field.fill(
    "Afeta quem usa as praças da cidade.\nSe virar lei, as praças devem ganhar iluminação.",
  );
  await item.getByRole("button", { name: /^Publicar/ }).click();
  await expect(page.getByText(/por Rui Revisor/)).toBeVisible();

  await page.goto(url);
  box = page.locator("section", {
    has: page.getByRole("heading", { name: "Entenda em 30 segundos" }),
  });
  const daily = page.getByRole("region", { name: "O que muda no seu dia a dia" });
  await expect(daily.getByText("O que pode mudar, se virar lei?")).toBeVisible();
  await expect(daily.getByRole("listitem")).toHaveText([
    /Afeta quem usa as praças da cidade\./,
    /as praças devem ganhar iluminação\./,
  ]);
  await expect(box).toContainText("revisadas pela equipe");
  await expect(box.getByRole("link", { name: "documento oficial" })).toHaveAttribute(
    "href",
    /example|http/,
  );
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test("imagens de compartilhamento nos três formatos e prévia de link", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Rota de imagem testada uma vez.");
  const [row] = await sql<{ id: string }>(
    `SELECT id FROM legislative_projects WHERE "externalId" = 'e2e-pl-10-2026'`,
  );
  const base = `/projetos-de-lei/${row!.id}/imagem`;
  for (const [formato, w, h] of [
    ["quadrado", 1080, 1080],
    ["retrato", 1080, 1350],
    ["story", 1080, 1920],
    ["og", 1200, 630],
  ] as const) {
    const res = await request.get(`${base}?formato=${formato}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = await res.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([w, h]);
  }
  const dl = await request.get(`${base}?formato=story&baixar=1`);
  expect(dl.headers()["content-disposition"]).toMatch(
    /attachment; filename="gravatai360-.*-1080x1920\.png"/,
  );
  expect((await request.get(`/projetos-de-lei/nao-existe/imagem`)).status()).toBe(404);

  // O link antigo (id) continua abrindo; prévia, canônico e compartilhar usam o link legível.
  const readable = "/projetos-de-lei/pl-10-2026";
  expect((await request.get(`${readable}/imagem?formato=og`)).status()).toBe(200);
  await page.goto(`/projetos-de-lei/${row!.id}`);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    new RegExp(`${readable}/imagem\\?formato=og$`),
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${readable}$`),
  );
  await page.getByRole("button", { name: "Compartilhar" }).click();
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /wa\.me/);
  await expect(page.getByRole("link", { name: /Story · 1080 × 1920/ })).toHaveAttribute(
    "href",
    `${readable}/imagem?formato=story&baixar=1`,
  );
});
