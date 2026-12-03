import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUpAdminWithMfa, sql } from "./helpers";

// Envios FICTÍCIOS do OpenBot, só no banco de testes. O token é o de playwright.config.ts.
const TOKEN = "e2e-inbox-".padEnd(64, "x");
const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const note = {
  id: "e2e:nota:feira",
  tipo: "nota",
  assunto: "prefeitura",
  titulo: "Feira de artesanato muda de lugar no centro",
  resumo:
    "A feira passa a funcionar na praça ao lado da prefeitura, aos sábados pela manhã. O aviso informa investimento de R$ 15.000,00 em barracas novas.",
  data: today,
  fonte: {
    url: "https://www.exemplo.gov.br/e2e/feira",
    nome: "Prefeitura (teste)",
    tipo: "oficial",
  },
  trechos: ["Aviso de teste: a feira será transferida; investimento de R$ 15.000,00 em barracas."],
};

test.beforeEach(async () => {
  await sql(`DELETE FROM agent_submissions WHERE agent = 'e2e'`);
  await sql(`DELETE FROM news_articles WHERE "sourceUrl" LIKE 'https://www.exemplo.gov.br/e2e/%'`);
});

test("OpenBot envia, verificador barra número inventado, pessoa publica e retira", async ({
  page,
  context,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Fluxo da API e do painel testado no desktop.");
  const url = "/api/openbot/envios";
  const body = {
    formato: "g360.openbot/v1",
    agente: "e2e",
    itens: [
      note,
      {
        ...note,
        id: "e2e:nota:inventada",
        fonte: { ...note.fonte, url: "https://www.exemplo.gov.br/e2e/outra" },
        resumo: `${note.resumo} O total passa de R$ 80.000,00.`,
      },
    ],
  };

  expect((await request.post(url, { data: body })).status()).toBe(401);
  expect(
    (await request.get(url, { headers: { Authorization: "Bearer token-errado" } })).status(),
  ).toBe(401);
  const ping = await request.get(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  expect(ping.ok()).toBe(true);
  expect(await ping.json()).toMatchObject({ ok: true, formato: "g360.openbot/v1" });

  const res = await request.post(url, {
    data: body,
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  expect(res.ok()).toBe(true);
  const json = (await res.json()) as {
    resultados: { id: string; situacao: string; problemas: string[] }[];
  };
  expect(json.resultados.map((r) => r.situacao)).toEqual(["recebido", "recusado"]);
  expect(json.resultados[1]!.problemas.join()).toMatch(/80000/);

  // Nada no site antes da revisão.
  await page.goto("/noticias?tipo=cidade");
  await expect(page.getByText(note.titulo)).toHaveCount(0);

  await signUpAdminWithMfa(page, context, "Rui Revisor");
  await page.goto("/admin/openbot");
  await expect(page.getByRole("heading", { name: "Notas aguardando revisão (1)" })).toBeVisible();
  const item = page.locator("li", { has: page.getByLabel("Título") }).first();
  await expect(item.getByLabel("Título")).toHaveValue(note.titulo);

  // Revisor muda o valor: o verificador barra.
  await item.getByLabel(/^Resumo/).fill(note.resumo.replace("15.000,00", "51.000,00"));
  await item.getByRole("button", { name: /^Publicar/ }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Corrija antes de publicar" }),
  ).toContainText("51000");

  await page
    .getByRole("button", { name: /^Publicar/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Notas aguardando revisão (0)" })).toBeVisible();
  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "entityType" = 'agent_submission' ORDER BY "createdAt"`,
  );
  expect(audit.map((a) => a.action)).toEqual(
    expect.arrayContaining(["openbot.submit", "openbot.publish"]),
  );

  await page.goto("/noticias?tipo=cidade");
  await expect(page.getByRole("heading", { name: note.titulo })).toBeVisible();
  await expect(page.getByText("escrito com apoio de IA e revisado pela equipe")).toBeVisible();
  await expect(page.getByRole("link", { name: /Fonte: Prefeitura \(teste\)/ })).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Reenviar depois da revisão não muda nada.
  const again = await request.post(url, {
    data: { ...body, itens: [note] },
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  expect(((await again.json()) as typeof json).resultados[0]!.situacao).toBe("duplicado");

  await page.goto("/admin/openbot");
  await page
    .getByRole("button", { name: /Retirar do site/ })
    .first()
    .click();
  await expect(page.getByText("Nenhuma nota publicada.")).toBeVisible();
  await page.goto("/noticias?tipo=cidade");
  await expect(page.getByText(note.titulo)).toHaveCount(0);
});

test("cidadão não acessa a fila do OpenBot", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Regra de acesso testada no desktop.");
  await page.goto("/admin/openbot");
  await expect(page).toHaveURL(/\/entrar\?retorno=/);
});
