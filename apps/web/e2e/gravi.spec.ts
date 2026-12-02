import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp, sql, uniqueEmail } from "./helpers";

test("busca encontra dados publicados e oferece o Gravi", async ({ page }) => {
  await page.goto("/busca?q=Alfa");
  await expect(page.getByText(/resultados? para “Alfa”/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Vereadora Teste Alfa" })).toHaveAttribute(
    "href",
    "/representantes/vereadora-teste-alfa",
  );
  await expect(page.getByRole("link", { name: "Perguntar ao Gravi" })).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test("Gravi pelo OpenBot: fonte conferida, número inventado barrado, agente fora do ar e limite diário", async ({
  page,
}) => {
  const email = uniqueEmail("gravi");
  await signUp(page, "Hugo Teste", email);
  await page.goto("/ia");
  await page.getByLabel("Sua pergunta").fill("Quem é a vereadora Alfa?");
  await page.getByRole("button", { name: "Perguntar ao Gravi" }).click();
  const answer = page.locator("section[aria-labelledby=resposta]");
  await expect(answer.getByText("Encontrei Vereadora Teste Alfa")).toBeVisible();
  await expect(answer.getByRole("link", { name: "Vereadora Teste Alfa" })).toHaveAttribute(
    "href",
    "/representantes/vereadora-teste-alfa",
  );
  await expect(answer.getByText(/Conferido automaticamente/)).toBeVisible();

  // Sem dados no site: responde sem chamar o agente
  await page.getByLabel("Sua pergunta").fill("Quanto custou o viaduto xyzzy?");
  await page.getByRole("button", { name: "Perguntar ao Gravi" }).click();
  await expect(
    answer.getByText("Não encontrei dados publicados no site sobre isso."),
  ).toBeVisible();
  await expect(answer.getByText(/Conferido automaticamente/)).toHaveCount(0);

  await page.getByLabel("Sua pergunta").fill("Pode inventar quanto a vereadora Alfa gastou?");
  await page.getByRole("button", { name: "Perguntar ao Gravi" }).click();
  await expect(answer.getByText(/Não consegui conferir a resposta/)).toBeVisible();
  await expect(page.getByText("9.999.999")).toHaveCount(0);

  const rows = await sql<{ status: string; problems: string[] }>(
    `SELECT q.status, q.problems FROM ai_queries q JOIN users u ON u.id = q."userId" WHERE u.email = $1 ORDER BY q."createdAt"`,
    [email],
  );
  expect(rows.map((r) => r.status)).toEqual(["answered", "insufficient", "unverified"]);
  expect(rows[0]!.problems).toEqual([]);
  expect(rows[2]!.problems.join(" ")).toMatch(/Número sem origem/);

  // Agente fora do ar: o site avisa e indica a busca (o portal não depende do OpenBot)
  await page.getByLabel("Sua pergunta").fill("A vereadora Alfa com agente fora do ar");
  await page.getByRole("button", { name: "Perguntar ao Gravi" }).click();
  await expect(page.getByText(/não conseguiu responder agora/)).toBeVisible();

  // Limite diário (4 nos testes): a pergunta com erro também conta
  await page.getByLabel("Sua pergunta").fill("Mais uma pergunta sobre a Alfa");
  await page.getByRole("button", { name: "Perguntar ao Gravi" }).click();
  await expect(page.getByText(/Você já fez 4 perguntas nas últimas 24 horas/)).toBeVisible();
});

test("Gravi pede login", async ({ page }) => {
  await page.goto("/ia");
  await expect(page.getByRole("link", { name: "Entre na sua conta" })).toBeVisible();
});
