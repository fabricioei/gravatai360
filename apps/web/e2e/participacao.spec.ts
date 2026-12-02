import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signUp, signUpAdminWithMfa, sql, uniqueEmail } from "./helpers";

async function a11yAndOverflow(page: Page) {
  // Next 16 envia os metadados em streaming: espera o título antes do axe.
  await expect(page).toHaveTitle(/\S/);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
}

test("páginas de participação abrem acessíveis e sem rolagem lateral", async ({ page }) => {
  for (const path of ["/participacao", "/ideias", "/minha-voz", "/consultas", "/meu-bairro"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await a11yAndOverflow(page);
  }
  await page.goto("/notificacoes");
  await expect(page).toHaveURL(/\/entrar\?retorno=/);
});

test("ideia com campos curtos mostra os erros sem perder a página", async ({ page }) => {
  await signUp(page, "Bruna Teste", uniqueEmail("ideia"));
  await page.goto("/ideias/nova");
  await page.getByLabel("Título da ideia").fill("Curta");
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Revise os campos" })).toBeVisible();
  await expect(page.getByText("Título: escreva ao menos 10 caracteres.")).toBeVisible();
  await expect(page.getByLabel("Título da ideia")).toHaveAttribute("aria-invalid", "true");
  await a11yAndOverflow(page);
});

test("pergunta e ideia passam por moderação, entrega e resposta, com avisos e auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  const tag = Date.now().toString(36);
  const citizenEmail = uniqueEmail("cidadao");
  await signUp(page, "Carla Cidadã Sobrenome", citizenEmail);

  // Pergunta pública
  await page.goto("/minha-voz");
  await page
    .getByLabel("Para quem é a pergunta?")
    .selectOption({ label: "Vereadora Teste Alfa · Vereador(a)" });
  const subject = `Iluminação da praça ${tag}`;
  await page.getByLabel("Assunto").fill(subject);
  await page
    .getByLabel("Sua pergunta")
    .fill("Quando a iluminação da praça central será consertada? Está apagada há semanas.");
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  await page.waitForURL(/\/minha-voz\/G360-\d{4}-[A-Z0-9]{6}\?enviada=1/);
  const protocol = page.url().match(/G360-\d{4}-[A-Z0-9]{6}/)![0];
  await expect(page.getByRole("status").filter({ hasText: protocol })).toBeVisible();

  // Ideia
  await page.goto("/ideias/nova");
  const title = `Bicicletário na estação ${tag}`;
  await page.getByLabel("Título da ideia").fill(title);
  await page.getByLabel("Categoria").selectOption("Mobilidade e trânsito");
  await page
    .getByLabel("Qual é o problema?")
    .fill("Não há lugar seguro para deixar a bicicleta perto da estação.");
  await page
    .getByLabel("O que você propõe?")
    .fill("Instalar um bicicletário coberto com vinte vagas ao lado da estação.");
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  await page.waitForURL(/\/ideias\/[^/?]+\?enviada=1/);
  const ideaUrl = new URL(page.url()).pathname;
  await expect(page.getByText("Aguardando moderação")).toBeVisible();

  // Antes da moderação nada aparece para o público
  await context.clearCookies();
  expect((await page.goto(ideaUrl))!.status()).toBe(404);
  expect((await page.goto(`/minha-voz/${protocol}`))!.status()).toBe(404);

  // Moderação
  const started = new Date();
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/moderacao");
  await page.getByRole("button", { name: `Aprovar ${title}` }).click();
  await expect(page.getByRole("button", { name: `Aprovar ${title}` })).toHaveCount(0);
  await page.getByRole("button", { name: `Aprovar ${subject}` }).click();
  const item = page.locator("li").filter({ hasText: protocol });
  await item.getByLabel("Canal da entrega").fill("E-mail oficial do gabinete");
  await item.getByRole("button", { name: /Registrar entrega/ }).click();
  await item
    .getByLabel("Resposta recebida (texto integral)")
    .fill("A troca das lâmpadas está programada para a próxima semana.");
  await item.getByRole("button", { name: /Publicar resposta/ }).click();
  await expect(page.locator("li").filter({ hasText: protocol })).toHaveCount(0);

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "createdAt" >= $1 AND action LIKE ANY(ARRAY['moderation.%','question.%'])`,
    [started],
  );
  expect(audit.map((a) => a.action).sort()).toEqual([
    "moderation.approve",
    "moderation.approve",
    "question.answered",
    "question.delivered",
  ]);
  const notes = await sql<{ title: string }>(
    `SELECT n.title FROM notifications n JOIN users u ON u.id = n."userId" WHERE u.email = $1 ORDER BY n."createdAt"`,
    [citizenEmail],
  );
  expect(notes.map((n) => n.title)).toEqual([
    "Sua ideia foi aprovada",
    "Sua pergunta foi aprovada",
    "Pergunta entregue ao representante",
    "Sua pergunta recebeu resposta",
  ]);

  // Público vê a ideia e a resposta, só com o primeiro nome do autor
  await context.clearCookies();
  await page.goto("/ideias");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toContainText("por Carla");
  await expect(page.getByText("Carla Cidadã Sobrenome")).toHaveCount(0);
  await page.goto(`/minha-voz/${protocol}`);
  await expect(page.getByText("A troca das lâmpadas está programada")).toBeVisible();
  await expect(page.getByText("Resposta recebida", { exact: true }).first()).toBeVisible();
  await a11yAndOverflow(page);
});

test("consulta aberta aceita uma opinião por conta e permite trocar", async ({ page }) => {
  const [c] = await sql<{ id: string }>(
    `INSERT INTO public_consultations (id, title, description, "opensAt", "closesAt")
     VALUES ($1, 'Consulta fictícia de teste E2E', 'Descrição fictícia usada apenas no banco de testes automatizados.', now() - interval '1 day', now() + interval '1 day')
     RETURNING id`,
    [`e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`],
  );
  await page.goto(`/consultas/${c!.id}`);
  await expect(page.getByRole("link", { name: "Entre na sua conta" })).toBeVisible();
  await signUp(page, "Dora Teste", uniqueEmail("consulta"));
  await page.goto(`/consultas/${c!.id}`);
  await page.getByRole("button", { name: "Sou a favor", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sou a favor", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("row", { name: /^Sou a favor 1 100%$/ })).toBeVisible();
  await page.getByRole("button", { name: "Sou contra" }).click();
  await expect(page.getByRole("button", { name: "Sou contra" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("row", { name: /^Sou contra 1 100%$/ })).toBeVisible();
  const votes = await sql<{ n: string }>(
    `SELECT count(*) AS n FROM consultation_votes WHERE "consultationId" = $1`,
    [c!.id],
  );
  expect(Number(votes[0]!.n)).toBe(1);
  await a11yAndOverflow(page);
});
