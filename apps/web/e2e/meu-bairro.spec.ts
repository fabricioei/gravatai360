import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";
import { signUp, signUpAdminWithMfa, sql, uniqueEmail } from "./helpers";

async function a11yAndOverflow(page: Page) {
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

/** JPEG com EXIF (marca e modelo de câmera fictícios) para provar que os metadados somem. */
async function photoWithExif() {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: "#7a6a55" } })
    .jpeg()
    .withExif({ IFD0: { Make: "CameraTeste", Model: "ModeloSecreto123" } })
    .toBuffer();
}

async function stepToProblem(page: Page, hint: string) {
  await page.getByRole("button", { name: /Seguir sem foto|Continuar/ }).click();
  await page.getByLabel("Rua e ponto de referência").fill(hint);
  await page.getByRole("button", { name: "Continuar" }).click();
}

test("registro em etapas é acessível e aponta o que falta em cada etapa", async ({ page }) => {
  await signUp(page, "Eva Teste", uniqueEmail("bairro"));
  await page.goto("/meu-bairro/novo");
  await a11yAndOverflow(page);
  await expect(page.getByRole("heading", { name: "Mostre o problema" })).toBeVisible();
  await page.getByRole("button", { name: "Seguir sem foto" }).click();
  await expect(page.getByRole("heading", { name: "Onde fica?" })).toBeFocused();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Escreva a rua e um ponto de referência")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill("Rua Fictícia, perto da escola");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Qual é o problema?" })).toBeVisible();
  await a11yAndOverflow(page);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Escolha a categoria.")).toBeVisible();
  await expect(page.getByText("Título: escreva ao menos 5 caracteres.")).toBeVisible();
  await expect(page.getByText("Descrição: escreva ao menos 20 caracteres.")).toBeVisible();
  // 14 categorias administráveis, com o nome de cada uma
  await expect(page.getByRole("radio")).toHaveCount(14);
  await page.getByText("Iluminação pública", { exact: true }).click();
  await page.getByLabel("Título").fill("Poste apagado");
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Poste apagado há duas semanas na esquina.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Confira e envie" })).toBeVisible();
  await expect(page.getByText("Iluminação pública: Poste apagado")).toBeVisible();
  // Voltar para editar mantém o que foi escrito
  await page.getByRole("button", { name: "Editar Local" }).click();
  await expect(page.getByLabel("Rua e ponto de referência")).toHaveValue(
    "Rua Fictícia, perto da escola",
  );
  await a11yAndOverflow(page);
});

test("anonimato público: o nome do autor não aparece na ocorrência", async ({ page }) => {
  await signUp(page, "Olga Anônima Sobrenome", uniqueEmail("anon"));
  await page.goto("/meu-bairro/novo");
  await stepToProblem(page, "Rua Fictícia Anônima, perto da praça");
  await page.getByText("Praças e parques", { exact: true }).click();
  await page.getByLabel("Título").fill("Brinquedo quebrado na praça");
  await page
    .getByLabel("O que está acontecendo?")
    .fill("O balanço está quebrado e com ferro exposto, perigoso para crianças.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByText("Anônimo no site").click();
  await page.getByRole("button", { name: "Enviar ocorrência" }).click();
  await page.waitForURL(/\/meu-bairro\/ocorrencias\/G360-\d{4}-\d{6}\?enviado=1/);
  await expect(page.getByText(/Ocorrência recebida\. Protocolo G360-\d{4}-\d{6}/)).toBeVisible();
  await expect(page.getByText("por Morador anônimo")).toBeVisible();
  await expect(page.getByRole("main").getByText("Olga")).toHaveCount(0);
  const protocol = new URL(page.url()).pathname.split("/").pop()!;
  const [row] = await sql<{ anonymous: boolean; slug: string; status: string }>(
    `SELECT r.anonymous, c.slug, r.status FROM citizen_reports r JOIN report_categories c ON c.id = r."categoryId" WHERE r.protocol = $1`,
    [protocol],
  );
  expect(row).toEqual({ anonymous: true, slug: "pracas-e-parques", status: "UNDER_MODERATION" });
  await a11yAndOverflow(page);
});

test("ocorrência com foto: protocolo, sem EXIF, moderação, encaminhamento, apoio único, comentário e duplicidade", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  // Isola das execuções anteriores (outros aparelhos) no mesmo ponto: só dados deste teste.
  await sql(
    `DELETE FROM citizen_reports WHERE "locationHint" LIKE 'Rua Fictícia %, esquina com a Rua Teste'`,
  );
  const tag = Date.now().toString(36);
  const hint = `Rua Fictícia ${tag}, esquina com a Rua Teste`;
  const title = `Buraco grande ${tag}`;
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.944123, longitude: -50.991987 });

  const authorEmail = uniqueEmail("autor");
  await signUp(page, "Fábio Morador Sobrenome", authorEmail);
  await page.goto("/meu-bairro/novo");
  await page.getByLabel("Escolher da galeria").setInputFiles({
    name: "buraco.jpg",
    mimeType: "image/jpeg",
    buffer: await photoWithExif(),
  });
  await expect(page.getByRole("img", { name: "Foto 1 escolhida" })).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Usar minha localização" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill(hint);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByText("Buracos nas ruas", { exact: true }).click();
  await page.getByLabel("Título").fill(title);
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Buraco grande no meio da pista, carros desviam pela contramão.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Enviar ocorrência" }).click();
  await page.waitForURL(/\/meu-bairro\/ocorrencias\/G360-\d{4}-\d{6}\?enviado=1/);
  const reportPath = new URL(page.url()).pathname;
  const protocol = reportPath.split("/").pop()!;

  const [row] = await sql<{
    id: string;
    lat: number;
    lng: number;
    status: string;
    key: string;
    events: string[];
  }>(
    `SELECT r.id, ST_Y(location) AS lat, ST_X(location) AS lng, r.status, m.key,
            (SELECT array_agg(type ORDER BY "createdAt") FROM report_events e WHERE e."reportId" = r.id) AS events
     FROM citizen_reports r JOIN report_media m ON m."reportId" = r.id WHERE r.protocol = $1`,
    [protocol],
  );
  expect(row).toMatchObject({
    lat: -29.944,
    lng: -50.992,
    status: "UNDER_MODERATION",
    events: ["CREATED"],
  });
  expect(row!.key).toMatch(/^reports\/[a-f0-9]{32}\.webp$/);
  await expect(page.getByRole("img", { name: /Foto 1 enviada pelo morador/ })).toBeVisible();

  // Antes da moderação: nem a página nem a foto são públicas
  await context.clearCookies();
  expect((await page.goto(reportPath))!.status()).toBe(404);
  expect((await page.request.get(`/api/fotos/${row!.key}`)).status()).toBe(404);
  // Endereço antigo redireciona para o protocolo
  const legacy = await page.request.get(`/meu-bairro/problemas/${row!.id}`, { maxRedirects: 0 });
  expect(legacy.status()).toBe(308);
  expect(legacy.headers()["location"]).toContain(reportPath);

  // Moderação aprova e registra o encaminhamento
  const started = new Date();
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/moderacao");
  await page.getByRole("button", { name: `Aprovar ${title}` }).click();
  await expect(page.getByRole("button", { name: `Aprovar ${title}` })).toHaveCount(0);
  const item = page.getByRole("listitem").filter({ hasText: protocol });
  await item.getByLabel("Nova situação").selectOption("FORWARDED");
  await item.getByLabel("Encaminhada para / canal").fill("Ouvidoria (teste)");
  await item.getByLabel("Protocolo oficial").fill("OUV-123");
  await item.getByRole("button", { name: /^Salvar/ }).click();
  await expect(item.getByText("Encaminhada", { exact: true }).first()).toBeVisible();

  // Foto pública, regravada em WebP e sem os metadados da câmera
  await context.clearCookies();
  const photo = await page.request.get(`/api/fotos/${row!.key}`);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/webp");
  const bytes = await photo.body();
  const meta = await sharp(bytes).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.exif).toBeUndefined();
  expect(bytes.includes(Buffer.from("CameraTeste"))).toBe(false);
  expect(bytes.includes(Buffer.from("ModeloSecreto123"))).toBe(false);

  // Página pública: linha do tempo com encaminhamento separado de resposta
  await page.goto(reportPath);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("Encaminhamento realizado", { exact: true })).toBeVisible();
  await expect(page.getByText("Protocolo oficial: OUV-123")).toBeVisible();
  await expect(page.getByText("Próxima etapa esperada: Vereador respondeu.")).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    new RegExp(tag),
  );

  // Vizinho tenta registrar o mesmo problema perto dali: recebe sugestão de apoiar o existente
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.9443, longitude: -50.9921 });
  await signUp(page, "Gina Vizinha", uniqueEmail("vizinha"));
  await page.goto("/meu-bairro/novo");
  await page.getByRole("button", { name: "Seguir sem foto" }).click();
  await page.getByRole("button", { name: "Usar minha localização" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill("Perto da esquina da Rua Teste");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByText("Buracos nas ruas", { exact: true }).click();
  await page.getByLabel("Título").fill("Buraco enorme");
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Tem um buraco enorme nessa rua, já furou pneu de vizinho.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Enviar ocorrência" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Já existe uma ocorrência parecida" });
  await expect(alert).toBeVisible();
  await alert.getByRole("link", { name: new RegExp(title) }).click();
  await page.waitForURL(`**${reportPath}`);

  // "Esse problema também me afeta": uma vez por conta
  await page.getByRole("button", { name: "Esse problema também me afeta" }).click();
  await expect(page.getByRole("button", { name: /Você apoia/ })).toBeVisible();
  await expect(page.getByText("pessoa também afetada")).toBeVisible();
  const [support] = await sql<{ n: number }>(
    `SELECT count(*)::int AS n FROM report_supports WHERE "reportId" = $1`,
    [row!.id],
  );
  expect(support!.n).toBe(1);
  await page.getByLabel("Seu comentário").fill("Passo aqui todo dia, está piorando.");
  await page.getByRole("button", { name: "Comentar" }).click();
  await expect(page.getByText("Comentário enviado.")).toBeVisible();
  await expect(page.getByText("aguardando moderação (só você vê)")).toBeVisible();
  await a11yAndOverflow(page);

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "createdAt" >= $1 AND "entityType" = 'report' ORDER BY "createdAt"`,
    [started],
  );
  expect(audit.map((a) => a.action)).toEqual(["moderation.approve", "report.status"]);
  const notes = await sql<{ title: string }>(
    `SELECT n.title FROM notifications n JOIN users u ON u.id = n."userId" WHERE u.email = $1 ORDER BY n.title`,
    [authorEmail],
  );
  expect(notes.map((n) => n.title)).toEqual([
    "Ocorrência mudou de situação",
    "Seu registro foi aprovado",
  ]);

  // Público vê a lista com o primeiro nome do autor, o protocolo e os indicadores reais
  await context.clearCookies();
  await page.goto("/meu-bairro");
  const card = page.getByRole("link", { name: new RegExp(tag) });
  await expect(card).toContainText("por Fábio");
  await expect(card).toContainText(protocol);
  await expect(page.getByText("Fábio Morador Sobrenome")).toHaveCount(0);
  await expect(page.getByText("Ocorrências registradas")).toBeVisible();
  await page.goto("/meu-bairro?situacao=encaminhadas&categoria=buracos-nas-ruas");
  await expect(page.getByRole("link", { name: new RegExp(tag) })).toBeVisible();
  await a11yAndOverflow(page);
});

test("página do bairro e mapa: contorno, indicadores, ponto no mapa e bairro já escolhido", async ({
  page,
}) => {
  const slug = `bairro-teste-${Date.now().toString(36)}`;
  // Quadrado pequeno no centro de Gravataí, como viria da malha oficial.
  const [n] = await sql<{ id: string }>(
    `INSERT INTO neighborhoods (id, "municipalityId", name, slug, "sourceUrl", boundary, "updatedAt")
     SELECT 'nb_' || $1, m.id, 'Bairro Teste', $1, 'https://www.ibge.gov.br/',
       ST_Multi(ST_GeomFromText('POLYGON((-51.0 -29.95,-50.98 -29.95,-50.98 -29.93,-51.0 -29.93,-51.0 -29.95))', 4326)),
       now()
     FROM municipalities m WHERE m.slug = 'gravatai' RETURNING id`,
    [slug],
  );
  expect(n).toBeTruthy();

  await page.goto(`/meu-bairro/${slug}`);
  await expect(page.getByRole("heading", { level: 1, name: "Bairro Teste" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Situação das ocorrências" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Mapa das ocorrências do bairro/ })).toBeVisible();
  await expect(page.getByText("Nenhuma solução confirmada no bairro até agora.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Registrar um problema aqui" })).toHaveAttribute(
    "href",
    `/meu-bairro/novo?bairro=${slug}`,
  );
  await a11yAndOverflow(page);

  // Bairro inexistente: 404.
  const missing = await page.goto("/meu-bairro/bairro-que-nao-existe");
  expect(missing?.status()).toBe(404);

  // Mapa com os filtros da lista; a API devolve GeoJSON público.
  await page.goto(`/meu-bairro?bairro=${slug}&visao=mapa`);
  await expect(
    page.getByRole("region", { name: "Mapa das ocorrências de Gravataí" }),
  ).toBeVisible();
  await expect(page.getByText(/ocorrências? com local no mapa/)).toBeVisible();
  const api = await page.request.get(`/api/meu-bairro/mapa?bairro=${slug}`);
  expect(api.ok()).toBe(true);
  expect((await api.json()).type).toBe("FeatureCollection");

  // Vindo do bairro, o formulário já abre com ele escolhido.
  await signUp(page, "Paula Bairro", uniqueEmail("bairro"));
  await page.goto(`/meu-bairro/novo?bairro=${slug}`);
  await page.getByRole("button", { name: /Seguir sem foto|Continuar/ }).click();
  await expect(page.getByLabel("Bairro")).toHaveValue(n!.id);
  await expect(page.getByRole("region", { name: /Mapa para marcar o local/ })).toBeVisible();

  await sql(`DELETE FROM neighborhoods WHERE id = $1`, [n!.id]);
});
