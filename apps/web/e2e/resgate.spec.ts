import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";
import { lastMailTo, signUpAdminWithMfa, sql } from "./helpers";

async function a11yAndOverflow(page: Page) {
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // Conteúdo do Instagram (incorporação oficial) é de terceiros: fora do nosso alcance.
    .exclude('iframe[src^="https://www.instagram.com/"]')
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  const wide = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= w) return [];
    return [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > w + 1)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
  });
  expect(wide, "elementos que passam da largura da tela").toEqual([]);
}

const email = (p: string) =>
  `${p}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@e2e.example`;

test("campanha: primeira dobra, acessibilidade e sem rolagem lateral", async ({ page }) => {
  await page.goto("/resgate-voluntario");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Governos passam\. A necessidade de salvar vidas permanece/i,
    }),
  ).toBeVisible();
  await expect(page.getByText(/ninguém pergunta quem governa/).first()).toBeVisible();
  for (const name of [
    "Eu apoio essa causa",
    "Acompanhar o Projeto de Lei",
    "Conhecer a proposta",
    "Compartilhar campanha",
  ])
    await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(page.getByText("Assinaturas confirmadas").first()).toBeVisible();
  await expect(page.getByText("Situação da proposta")).toBeVisible();
  // Etapa com fonte aparece concluída; etapas sem fonte ficam aguardando definição.
  await expect(page.locator("#etapa-interdicao")).toContainText("Interdição dos serviços");
  await expect(page.locator("#etapa-interdicao")).toContainText("Concluído");
  await expect(page.locator("#etapa-retomada")).toContainText("Aguardando definição");
  await expect(page.locator("meta[property='og:title']")).toHaveAttribute(
    "content",
    "Gravataí pela Vida — Eu Apoio o Resgate Voluntário",
  );
  await a11yAndOverflow(page);
});

test("molduras: foto, ajuste, formatos e download contam um apoiador único", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const before = Number(
    (await sql<{ n: string }>(`SELECT count(*) n FROM rescue_supporter_devices`))[0]!.n,
  );
  await page.goto("/resgate-voluntario#eu-apoio");
  const photo = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: "#6b8db5" },
  })
    .jpeg()
    .toBuffer();
  await page.getByLabel("Escolher foto da galeria").setInputFiles({
    name: "eu.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(page.getByRole("status").filter({ hasText: "Foto carregada" })).toBeVisible();
  await page.getByRole("button", { name: "Aumentar zoom" }).click();
  await page.getByText("GRAVATAÍ PELA VIDA", { exact: true }).click();
  for (const [format, size] of [
    ["Stories", [1080, 1920]],
    ["Perfil", [1080, 1080]],
    ["Quadrado", [1080, 1080]],
  ] as const) {
    await page.getByText(format, { exact: true }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar imagem" }).click();
    const file = await (await dl).path();
    const meta = await sharp(await readFile(file)).metadata();
    expect([meta.width, meta.height]).toEqual(size);
  }
  // Três downloads no mesmo aparelho contam uma vez só.
  await expect
    .poll(async () =>
      Number((await sql<{ n: string }>(`SELECT count(*) n FROM rescue_supporter_devices`))[0]!.n),
    )
    .toBe(before + 1);
});

test("abaixo-assinado: validação por e-mail, sem duplicidade e revogação", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const to = email("assina");
  await sql(`DELETE FROM rescue_signatures WHERE name = 'Maria Teste da Silva'`);
  const sign = async () => {
    await page.goto("/resgate-voluntario#assinar");
    await page.getByLabel("Nome completo").fill("Maria Teste da Silva");
    await page.getByLabel("Bairro", { exact: true }).fill("Bairro Parque dos Anjos");
    await page.getByLabel("E-mail (para confirmar a assinatura)").fill(to);
    await page.getByLabel("Mensagem (opcional)").fill("Resgate salva vidas no meu bairro.");
    await page.waitForTimeout(3100); // a proteção contra robôs recusa envio instantâneo
    await page.getByRole("checkbox", { name: /Autorizo o Gravataí360 a tratar/ }).check();
    await page.getByRole("button", { name: "Assinar e confirmar por e-mail" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Enviamos um link de confirmação" }),
    ).toBeVisible();
  };
  await sign();
  // Pendente não conta e guarda o e-mail só até a confirmação.
  const [pending] = await sql<{ email: string | null; confirmedAt: Date | null; key: string }>(
    `SELECT email, "confirmedAt", "neighborhoodKey" AS key FROM rescue_signatures WHERE email = $1`,
    [to],
  );
  expect(pending?.confirmedAt).toBeNull();
  expect(pending?.key).toBe("parque dos anjos");

  await expect.poll(() => lastMailTo(to)).not.toBeNull();
  const mail = (await lastMailTo(to))!;
  const confirm = mail.text.match(/https?:\/\/\S+\/confirmar\?t=\S+/)![0];
  const revoke = mail.text.match(/https?:\/\/\S+\/revogar\?t=\S+/)![0];

  await page.goto(confirm);
  await page.getByRole("button", { name: "Confirmar minha assinatura" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Assinatura confirmada" })).toBeVisible();
  const rows = await sql<{ email: string | null; confirmedAt: Date | null }>(
    `SELECT email, "confirmedAt" FROM rescue_signatures WHERE "neighborhoodKey" = 'parque dos anjos' AND name = 'Maria Teste da Silva'`,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]!.confirmedAt).not.toBeNull();
  expect(rows[0]!.email).toBeNull(); // e-mail apagado após a confirmação

  // Mesmo e-mail de novo: resposta neutra e nenhuma linha nova.
  await sign();
  expect(
    await sql(`SELECT 1 FROM rescue_signatures WHERE name = 'Maria Teste da Silva'`),
  ).toHaveLength(1);

  // O link já usado não confirma de novo.
  await page.goto(confirm);
  await page.getByRole("button", { name: "Confirmar minha assinatura" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "já foi usado" })).toBeVisible();

  await page.goto(revoke);
  await page.getByRole("button", { name: "Retirar assinatura e apagar meus dados" }).click();
  await expect(page.getByRole("status").filter({ hasText: "dados foram apagados" })).toBeVisible();
  expect(
    await sql(`SELECT 1 FROM rescue_signatures WHERE name = 'Maria Teste da Silva'`),
  ).toHaveLength(0);
});

test("mural com foto autorizada passa pela moderação; painel edita a linha do tempo", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const text = `Força, voluntários! ${Date.now()}`;
  await page.goto("/resgate-voluntario#eu-apoio");
  const photo = await sharp({
    create: { width: 900, height: 900, channels: 3, background: "#a05050" },
  })
    .jpeg()
    .withExif({ IFD0: { Make: "CameraTeste", Model: "ModeloSecreto123" } })
    .toBuffer();
  await page.getByLabel("Escolher foto da galeria").setInputFiles({
    name: "eu.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(page.getByRole("status").filter({ hasText: "Foto carregada" })).toBeVisible();
  await page.getByLabel("Mensagem de apoio").fill(text);
  await page.getByRole("radio", { name: "Anjos do Asfalto" }).check();
  await page.waitForTimeout(3100);
  await page
    .getByRole("checkbox", { name: "Autorizo publicar este recado no mural da campanha." })
    .check();
  await page.getByRole("checkbox", { name: /Autorizo publicar no mural a imagem/ }).check();
  await page.getByRole("button", { name: "Enviar meu recado" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "aparece no mural depois da moderação" }),
  ).toBeVisible();
  const [msg] = await sql<{ photoKey: string; moderation: string }>(
    `SELECT "photoKey", moderation FROM rescue_messages WHERE message = $1`,
    [text],
  );
  expect(msg?.moderation).toBe("PENDING");
  expect(msg?.photoKey).toMatch(/^resgate\/[a-f0-9]{32}\.webp$/);
  // Pendente: foto não é pública.
  expect((await page.request.get(`/api/fotos/${msg!.photoKey}`)).status()).toBe(404);
  await page.reload();
  await expect(page.getByText(text)).toHaveCount(0);

  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/resgate/depoimentos");
  await page.getByRole("button", { name: `Aprovar: ${text.slice(0, 40)}` }).click();
  await expect(page.getByRole("button", { name: `Aprovar: ${text.slice(0, 40)}` })).toHaveCount(0);

  const res = await page.request.get(`/api/fotos/${msg!.photoKey}`);
  expect(res.status()).toBe(200);
  const meta = await sharp(await res.body()).metadata();
  expect(meta.exif).toBeUndefined(); // regravada sem metadados
  await page.goto("/resgate-voluntario#mural");
  await expect(page.getByText(text)).toBeVisible();

  // Linha do tempo: concluir etapa sem fonte é recusado; com fonte vai ao ar.
  await page.goto("/admin/resgate/linha-do-tempo");
  const step = page.locator("li#mobilizacao");
  await step.getByLabel("Situação").selectOption("IN_PROGRESS");
  await step.getByLabel("Descrição (linguagem simples)").fill("Moradores organizam apoio.");
  await step.getByLabel("Fonte (link)").fill("https://example.org/fonte-oficial");
  await step.getByLabel("Nome da fonte").fill("Fonte de teste");
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    step.getByRole("button", { name: "Salvar etapa" }).click(),
  ]);
  await page.goto("/resgate-voluntario#linha-do-tempo");
  const pub = page.locator("#etapa-mobilizacao");
  await expect(pub.getByText("Em andamento")).toBeVisible();
  await expect(pub.getByRole("link", { name: "Fonte de teste" })).toBeVisible();

  // Relatório CSV sem e-mail.
  const csv = await page.request.get("/admin/resgate/assinaturas/exportar");
  expect(csv.status()).toBe(200);
  const body = await csv.text();
  expect(body).toContain("Total de assinaturas confirmadas");
  expect(body).not.toMatch(/@/);

  // Restaura a etapa para os outros testes.
  await sql(
    `UPDATE rescue_timeline_steps SET status='AWAITING_DEFINITION', description=NULL, "sourceUrl"=NULL, "sourceLabel"=NULL WHERE slug='mobilizacao'`,
  );
});

test("etapa 2: vereadores, contato, impacto, sugestões e documentos", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const stamp = Date.now();
  const sugText = `Formar convênio com o SAMU para treinamento conjunto ${stamp}`;
  const docTitle = `Ata de reunião sobre o resgate ${stamp}`;
  await sql(`DELETE FROM rescue_rep_positions`);
  await sql(`DELETE FROM rescue_suggestions WHERE text LIKE 'Formar convênio com o SAMU%'`);
  await sql(`DELETE FROM rescue_documents WHERE title LIKE 'Ata de reunião sobre o resgate %'`);

  await page.goto("/resgate-voluntario#vereadores");
  const alfa = page.locator("#vereadores li").filter({ hasText: "Vereadora Teste Alfa" });
  // Sem manifestação registrada: nunca aparece como oposição.
  await expect(alfa.getByText("Sem manifestação pública localizada")).toBeVisible();
  await expect(alfa.getByText("Projeto ainda não protocolado")).toBeVisible();
  // Contato: só canal institucional, abre no aparelho da pessoa.
  await alfa.getByRole("button", { name: /Escrever para/ }).click();
  await expect(alfa.getByLabel("Sua mensagem (edite como quiser)")).toHaveValue(
    /Vereadora Teste Alfa/,
  );
  await expect(alfa.getByRole("link", { name: "Abrir no meu e-mail" })).toHaveAttribute(
    "href",
    /^mailto:alfa@example\.org\?subject=/,
  );
  // Impacto: só números publicados, cada um com fonte; o que falta é dito.
  const impacto = page.locator("#impacto");
  await expect(impacto.getByText("60 a 80", { exact: true })).toBeVisible();
  await expect(impacto.getByRole("link", { name: /Encontra Cachoeirinha/ }).first()).toBeVisible();
  await expect(impacto.getByText(/Ainda sem dado com fonte: .*tempo médio/)).toBeVisible();
  await expect(impacto.getByText("Dados aguardando confirmação")).toHaveCount(0);

  // Sugestão pública → moderação.
  await page.goto("/resgate-voluntario#solucoes");
  await page.getByLabel("Sua sugestão").fill(sugText);
  await page.waitForTimeout(3100);
  await page.getByRole("button", { name: "Enviar sugestão" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sugestão recebida" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(sugText)).toHaveCount(0);

  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/resgate/sugestoes");
  await page.getByRole("button", { name: `Aprovar sugestão: ${sugText.slice(0, 40)}` }).click();
  await expect(
    page.getByRole("button", { name: `Aprovar sugestão: ${sugText.slice(0, 40)}` }),
  ).toHaveCount(0);
  await page.goto("/resgate-voluntario#solucoes");
  await expect(page.getByText(sugText)).toBeVisible();

  // Posicionamento: "apoio" sem fonte é recusado; com fonte e data vai ao ar.
  await page.goto("/admin/resgate/vereadores");
  const row = page.locator("li#vereadora-teste-alfa");
  await row.getByLabel("Classificação").selectOption("SUPPORT");
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST"),
    row.getByRole("button", { name: /^Salvar/ }).click(),
  ]);
  expect(await sql(`SELECT 1 FROM rescue_rep_positions`)).toHaveLength(0);
  await page.goto("/admin/resgate/vereadores");
  await row.getByLabel("Classificação").selectOption("SUPPORT");
  await row.getByLabel("Data da manifestação").fill("2026-11-20");
  await row
    .getByLabel("Trecho ou resumo fiel da manifestação")
    .fill("Defendeu o projeto em plenário.");
  await row.getByLabel("Fonte (link)").fill("https://example.org/sessao");
  await row.getByLabel("Nome da fonte").fill("Ata da sessão");
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    row.getByRole("button", { name: /^Salvar/ }).click(),
  ]);
  await page.goto("/resgate-voluntario#vereadores");
  await expect(alfa.getByText("Apoio declarado")).toBeVisible();
  await expect(alfa.getByRole("link", { name: "Ata da sessão" })).toBeVisible();

  // Documento cadastrado aparece na biblioteca e respeita os filtros.
  await page.goto("/admin/resgate/documentos");
  const form = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Cadastrar documento" }) });
  await form.getByLabel("Título").fill(docTitle);
  await form.getByLabel("Categoria").selectOption("HEARING_MINUTES");
  await form.getByLabel("Data do documento").fill("2026-11-10");
  await form.getByLabel("Link do documento original (https)").fill("https://example.org/ata.pdf");
  await form.getByLabel("Fonte (órgão, veículo)").fill("Câmara Municipal");
  await form.getByLabel("Publicado no site").check();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    form.getByRole("button", { name: "Cadastrar documento" }).click(),
  ]);
  await page.goto(`/resgate-voluntario/documentos?q=${stamp}`);
  await expect(page.getByRole("link", { name: docTitle })).toBeVisible();
  await page.goto(`/resgate-voluntario/documentos?q=${stamp}&categoria=COURT_DECISION`);
  await expect(page.getByRole("link", { name: docTitle })).toHaveCount(0);
  await a11yAndOverflow(page);

  await sql(`DELETE FROM rescue_rep_positions`);
});

test("etapa 3: apoio por bairro, relatório em PDF e novidades revisadas", async ({
  page,
  context,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const stamp = Date.now();
  const title = `Câmara recebe ofício sobre o resgate ${stamp}`;
  await sql(`DELETE FROM rescue_updates WHERE title LIKE 'Câmara recebe ofício sobre o resgate %'`);

  await page.goto("/resgate-voluntario#apoio-por-bairro");
  await expect(
    page.getByRole("heading", { name: "Gravataí inteira pedindo a mesma coisa" }),
  ).toBeVisible();
  // Nenhum ponto ou endereço: só totais por bairro.
  await expect(page.locator("#apoio-por-bairro")).not.toContainText(/rua |avenida /i);

  // Relatório consolidado, sem e-mail.
  await page.goto("/resgate-voluntario/relatorio");
  await expect(page.getByRole("heading", { level: 1, name: /Gravataí pela Vida/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar em PDF ou imprimir" })).toBeVisible();
  await expect(page.locator("article")).not.toContainText("@");
  await a11yAndOverflow(page);

  // Monitor: o agente envia; nada vai ao ar antes da revisão.
  const token = "e2e-inbox-".padEnd(64, "x");
  const denied = await request.post("/api/openbot/resgate", {
    headers: { authorization: "Bearer errado".padEnd(40, "x") },
    data: {},
  });
  expect(denied.status()).toBe(401);
  const bad = await request.post("/api/openbot/resgate", {
    headers: { authorization: `Bearer ${token}` },
    data: {
      formato: "g360.resgate/v1",
      itens: [{ titulo: title, resumo: "curto", fonte_url: "http://x" }],
    },
  });
  expect(bad.status()).toBe(422);
  const item = {
    titulo: title,
    resumo: "Ofício pede inclusão do projeto na pauta da próxima sessão.",
    fonte_url: `https://example.org/oficio-${stamp}`,
    fonte_nome: "Câmara Municipal",
  };
  const ok = await request.post("/api/openbot/resgate", {
    headers: { authorization: `Bearer ${token}` },
    data: { formato: "g360.resgate/v1", itens: [item, item] },
  });
  expect(ok.status()).toBe(200);
  const res = (await ok.json()) as { resultados: { situacao: string }[] };
  expect(res.resultados.map((r) => r.situacao)).toEqual(["recebido", "duplicado"]);
  await page.goto("/resgate-voluntario#linha-do-tempo");
  await expect(page.getByText(title)).toHaveCount(0);

  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/resgate/novidades");
  await page.getByRole("button", { name: `Publicar novidade: ${title.slice(0, 40)}` }).click();
  await expect(
    page.getByRole("button", { name: `Publicar novidade: ${title.slice(0, 40)}` }),
  ).toHaveCount(0);
  await page.goto("/resgate-voluntario#linha-do-tempo");
  await expect(page.getByText(title)).toBeVisible();

  for (const path of ["/admin/resgate/apoiadores", "/admin/resgate/relatorios"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await sql(`DELETE FROM rescue_updates WHERE title LIKE 'Câmara recebe ofício sobre o resgate %'`);
});

test("chave da campanha: fora do ar some para o público e a equipe ainda vê", async ({
  page,
  context,
  browser,
}, info) => {
  const anonPage = async () =>
    (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
  test.skip(info.project.name !== "desktop", "fluxo completo só no computador");
  const restore = () =>
    sql(`UPDATE rescue_settings SET value = value - 'published' WHERE key = 'campaign'`);
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/resgate/configuracoes");
  await page.getByLabel(/Campanha visível no site/).uncheck();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    page
      .getByRole("button", { name: /Salvar/ })
      .first()
      .click(),
  ]);
  try {
    await page.goto("/resgate-voluntario");
    await expect(page.getByText("Campanha fora do ar: só a equipe vê esta página.")).toBeVisible();
    const anon = await anonPage();
    const res = await anon.goto("/resgate-voluntario");
    expect(res?.status()).toBe(404);
    const sitemap = await (await anon.request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain("/resgate-voluntario");
    await anon.close();
  } finally {
    await restore();
  }
  const anon = await anonPage();
  expect((await anon.goto("/resgate-voluntario"))?.status()).toBe(200);
  await anon.close();
});
