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

/** JPEG com EXIF (marca e modelo de câmera fictícios) para provar que os metadados somem. */
async function photoWithExif() {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: "#7a6a55" } })
    .jpeg()
    .withExif({ IFD0: { Make: "CameraTeste", Model: "ModeloSecreto123" } })
    .toBuffer();
}

/** Escolhe a categoria e o local (etapas 1 e 2) e chega à etapa "Conte e envie". */
async function toLastStep(page: Page, category: string, hint: string) {
  await page.getByText(category, { exact: true }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByLabel("Rua e ponto de referência").fill(hint);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Conte e envie" })).toBeVisible();
}

async function giveTitle(page: Page, title: string) {
  await page.getByText("Dar um título (opcional)").click();
  await page.getByLabel("Título", { exact: true }).fill(title);
}

test("registro em 3 etapas é acessível, mostra para onde vai e aponta o que falta", async ({
  page,
}) => {
  await signUp(page, "Eva Teste", uniqueEmail("bairro"));
  await page.goto("/meu-bairro/novo");
  await a11yAndOverflow(page);
  await expect(page.getByRole("heading", { name: "Qual é o problema?" })).toBeVisible();
  // 14 categorias administráveis, com o nome de cada uma
  await expect(page.getByRole("radio")).toHaveCount(14);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Escolha o tipo de problema.")).toBeVisible();
  // Sem órgão cadastrado com fonte oficial, o site não inventa: a equipe identifica o setor.
  await page.getByText("Pavimentação", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Para onde vai" })).toBeVisible();
  await expect(
    page.getByText("Identifica o setor responsável da Prefeitura e encaminha pelo canal oficial", {
      exact: false,
    }),
  ).toBeVisible();
  // Iluminação: órgão da página oficial "Telefones úteis" da Prefeitura, com canal e fonte.
  await page.getByText("Iluminação pública", { exact: true }).click();
  await expect(
    page.getByText("Quem resolve: Secretaria Municipal de Infraestrutura (SEINFRA)"),
  ).toBeVisible();
  await expect(page.getByText("Troca de lâmpadas: 51 3600-7516", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "fonte oficial" })).toHaveAttribute(
    "href",
    "https://gravatai.atende.net/cidadao/pagina/telefones-uteis",
  );
  await a11yAndOverflow(page);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Onde fica?" })).toBeFocused();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Escreva a rua e um ponto de referência")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill("Rua Fictícia, perto da escola");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Conte e envie" })).toBeVisible();
  await page.getByRole("button", { name: "Enviar ocorrência" }).click();
  await expect(page.getByText("Conte o problema em poucas palavras")).toBeVisible();
  await expect(
    page.getByText("Sem título, usamos o tipo e o local", { exact: false }),
  ).toBeAttached();
  await a11yAndOverflow(page);
  // Alterar o local mantém o que foi escrito
  await page.getByRole("button", { name: "Alterar Local" }).click();
  await expect(page.getByLabel("Rua e ponto de referência")).toHaveValue(
    "Rua Fictícia, perto da escola",
  );
});

test("anonimato público: o nome do autor não aparece na ocorrência", async ({ page }) => {
  await signUp(page, "Olga Anônima Sobrenome", uniqueEmail("anon"));
  await page.goto("/meu-bairro/novo");
  await toLastStep(page, "Praças e parques", "Rua Fictícia Anônima, perto da praça");
  // Sem título: o servidor monta "Categoria: local"
  await page.getByLabel("O que está acontecendo?").fill("Balanço quebrado.");
  await page.getByText("Anônimo no site").click();
  await page.getByRole("button", { name: "Enviar ocorrência" }).click();
  await page.waitForURL(/\/meu-bairro\/ocorrencias\/G360-\d{4}-\d{6}\?enviado=1/);
  await expect(page.getByText(/Ocorrência recebida\. Protocolo G360-\d{4}-\d{6}/)).toBeVisible();
  await expect(page.getByText("por Morador anônimo")).toBeVisible();
  await expect(page.getByRole("main").getByText("Olga")).toHaveCount(0);
  const protocol = new URL(page.url()).pathname.split("/").pop()!;
  const [row] = await sql<{ anonymous: boolean; slug: string; status: string; title: string }>(
    `SELECT r.anonymous, c.slug, r.status, r.title FROM citizen_reports r JOIN report_categories c ON c.id = r."categoryId" WHERE r.protocol = $1`,
    [protocol],
  );
  expect(row).toEqual({
    anonymous: true,
    slug: "pracas-e-parques",
    status: "UNDER_MODERATION",
    title: "Praças e parques: Rua Fictícia Anônima, perto da praça",
  });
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
  // Órgão de teste (fonte e data obrigatórias) ligado à categoria de buracos
  await sql(
    `INSERT INTO public_agencies (id, name, acronym, channels, "sourceUrl", "checkedAt", "updatedAt")
     VALUES ('ag_e2e', 'Secretaria Municipal de Teste', 'SMTE', 'Telefone (51) 0000-0000',
             'https://example.org/fonte-oficial', '2026-12-04', now())
     ON CONFLICT (id) DO NOTHING`,
  );
  await sql(`UPDATE report_categories SET "agencyId" = 'ag_e2e' WHERE slug = 'buracos-nas-ruas'`);
  const tag = Date.now().toString(36);
  const hint = `Rua Fictícia ${tag}, esquina com a Rua Teste`;
  const title = `Buraco grande ${tag}`;
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.944123, longitude: -50.991987 });

  const authorEmail = uniqueEmail("autor");
  await signUp(page, "Fábio Morador Sobrenome", authorEmail);
  await page.goto("/meu-bairro/novo");
  await page.getByText("Buracos nas ruas", { exact: true }).click();
  // Órgão cadastrado com fonte: o morador vê quem resolve antes de enviar
  await expect(page.getByText("Quem resolve: Secretaria Municipal de Teste (SMTE)")).toBeVisible();
  await expect(page.getByText("Canal oficial do órgão: Telefone (51) 0000-0000")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Usar minha localização" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill(hint);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Buraco grande no meio da pista, carros desviam pela contramão.");
  await page.getByLabel("Da galeria").setInputFiles({
    name: "buraco.jpg",
    mimeType: "image/jpeg",
    buffer: await photoWithExif(),
  });
  await expect(page.getByRole("img", { name: "Foto 1 escolhida" })).toBeVisible();
  await giveTitle(page, title);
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
  await page.goto(`/admin/meu-bairro?q=${protocol}`);
  await page.getByRole("link", { name: `Gerenciar ${protocol}` }).click();
  await page.waitForURL(`**/admin/meu-bairro/${protocol}`);
  await page.getByLabel("Nova situação").selectOption("FORWARDED");
  await expect(page.getByLabel("Encaminhada para / canal")).toHaveValue(
    "Secretaria Municipal de Teste (SMTE)",
  );
  await page.getByLabel("Encaminhada para / canal").fill("Ouvidoria (teste)");
  await page.getByLabel("Protocolo oficial").fill("OUV-123");
  await page.getByRole("button", { name: "Salvar situação" }).click();
  await expect(page.getByText("Encaminhada", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Encaminhamento realizado").first()).toBeVisible();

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
  await expect(page.getByRole("heading", { name: "Quem resolve" })).toBeVisible();
  await expect(page.getByText("Quem resolve: Secretaria Municipal de Teste (SMTE)")).toBeVisible();
  await expect(page.getByText("Próxima etapa esperada: Vereador respondeu.")).toBeVisible();
  // Mapa com o local aproximado (ponto arredondado, cerca de 100 m)
  await expect(page.getByRole("heading", { name: "Onde fica" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Mapa com o local aproximado/ })).toBeVisible();
  await expect(page.getByText(/Ponto aproximado, cerca de 100 m/)).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    new RegExp(tag),
  );

  // Vizinho tenta registrar o mesmo problema perto dali: recebe sugestão de apoiar o existente
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.9443, longitude: -50.9921 });
  await signUp(page, "Gina Vizinha", uniqueEmail("vizinha"));
  await page.goto("/meu-bairro/novo");
  await page.getByText("Buracos nas ruas", { exact: true }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Usar minha localização" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByLabel("Rua e ponto de referência").fill("Perto da esquina da Rua Teste");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Tem um buraco enorme nessa rua, já furou pneu de vizinho.");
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
  await page.getByText("Iluminação pública", { exact: true }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Bairro")).toHaveValue(n!.id);
  await expect(page.getByRole("region", { name: /Mapa para marcar o local/ })).toBeVisible();

  await sql(`DELETE FROM neighborhoods WHERE id = $1`, [n!.id]);
});

test("painel do Meu Bairro: lista, foto oculta, correção, juntar duplicada, categoria e CSV", async ({
  page,
  context,
}) => {
  const tag = Date.now().toString(36);
  const { email } = await signUpAdminWithMfa(page, context);
  // Duas ocorrências publicadas sobre o mesmo problema, uma com foto, criadas direto no banco.
  const seed = await sql<{ id: string; protocol: string }>(
    `WITH u AS (SELECT id FROM users WHERE email = $1),
          c AS (SELECT id FROM report_categories WHERE slug = 'buracos-nas-ruas')
     INSERT INTO citizen_reports (id, "municipalityId", "userId", protocol, category, "categoryId",
       title, description, "locationHint", status, "updatedAt")
     SELECT 'rp_' || $2 || '_' || n, m.id, u.id, 'G360-2099-' || lpad((floor(random()*900000)+100000)::int::text, 6, '0'),
       'POTHOLE', c.id, 'Buraco painel ' || $2 || ' ' || n,
       'Buraco no meio da rua, telefone 51 99999-0000 do vizinho.', 'Rua do Painel', 'REGISTERED', now()
     FROM municipalities m, u, c, generate_series(1, 2) n WHERE m.slug = 'gravatai'
     RETURNING id, protocol`,
    [email, tag],
  );
  const [first, second] = seed.sort((a, b) => a.id.localeCompare(b.id));
  const key = `reports/${tag.padEnd(32, "0").slice(0, 32)}.webp`;
  await sql(`INSERT INTO report_media (id, "reportId", key) VALUES ($1, $2, $3)`, [
    `rm_${tag}`,
    second!.id,
    key,
  ]);

  // Lista com busca por protocolo
  await page.goto(`/admin/meu-bairro?q=${second!.protocol}`);
  await expect(page.getByRole("heading", { level: 1, name: "Meu Bairro" })).toBeVisible();
  await expect(page.getByText(`Buraco painel ${tag} 2`)).toBeVisible();
  await expect(page.getByText(`Buraco painel ${tag} 1`)).toHaveCount(0);
  await a11yAndOverflow(page);

  // Ocultar a foto: some do site, fica para a equipe
  await page.goto(`/admin/meu-bairro/${second!.protocol}`);
  await a11yAndOverflow(page);
  await page.getByLabel("Motivo", { exact: true }).fill("Placa de carro visível");
  await page.getByRole("button", { name: "Ocultar foto 1" }).click();
  await expect(page.getByText("oculta no site")).toBeVisible();
  const [media] = await sql<{ hidden: boolean }>(`SELECT hidden FROM report_media WHERE key = $1`, [
    key,
  ]);
  expect(media!.hidden).toBe(true);

  // Correção do texto com motivo; o texto anterior fica só na auditoria
  await page
    .getByLabel("Descrição")
    .fill("Buraco no meio da rua, carros desviam pela contramão o dia todo.");
  await page.getByLabel("Motivo da correção (fica só na auditoria)").fill("Tirar telefone");
  await page.getByRole("button", { name: "Salvar correção" }).click();
  await expect(page.getByText("Correção salva.")).toBeVisible();

  // Juntar a segunda à primeira: vira duplicada, autor e apoios passam para a original
  await page.getByLabel("Protocolo da original").fill(first!.protocol);
  await page.getByRole("button", { name: "Juntar" }).click();
  await expect(page.getByText("Duplicada", { exact: true }).first()).toBeVisible();
  const [dup] = await sql<{ status: string; duplicateOfId: string; description: string }>(
    `SELECT status, "duplicateOfId", description FROM citizen_reports WHERE id = $1`,
    [second!.id],
  );
  expect(dup).toMatchObject({ status: "DUPLICATE", duplicateOfId: first!.id });
  expect(dup!.description).not.toContain("99999");

  // Nova categoria (criada desativada para não mudar o formulário de outros testes em paralelo)
  await page.goto("/admin/meu-bairro/categorias");
  await a11yAndOverflow(page);
  const nova = page.getByRole("region", { name: "Nova categoria" });
  await nova.getByLabel("Nome").fill(`Teste ${tag}`);
  await nova.getByLabel("Endereço (slug)").fill(`teste-${tag}`);
  await nova.getByLabel("Ativa no formulário").uncheck();
  await nova.getByRole("button", { name: "Criar categoria" }).click();
  await expect(nova.getByText("Categoria criada.")).toBeVisible();

  // Órgão responsável: fonte oficial obrigatória
  await page.goto("/admin/meu-bairro/orgaos");
  await a11yAndOverflow(page);
  const orgao = page.getByRole("region", { name: "Novo órgão" });
  await orgao.getByLabel("Nome oficial").fill(`Órgão Teste ${tag}`);
  await orgao.getByLabel("Fonte oficial dos dados").fill("https://example.org/orgao");
  await orgao.getByLabel("Conferido em").fill("2026-12-04");
  await orgao.getByRole("button", { name: "Cadastrar órgão" }).click();
  await expect(orgao.getByText("Órgão cadastrado.")).toBeVisible();

  // Bairros (só leitura)
  await page.goto("/admin/meu-bairro/bairros");
  await expect(page.getByRole("heading", { level: 1, name: "Meu Bairro" })).toBeVisible();

  // CSV sem dado pessoal
  const csv = await page.request.get(`/admin/meu-bairro/exportar?q=${first!.protocol}`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const text = await csv.text();
  expect(text).toContain(first!.protocol);
  expect(text).not.toContain(email);
  expect(text).not.toContain("Ana Admin");

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "entityId" IN ($1, $2) OR action IN ('report.export', 'report.category.create')
     ORDER BY "createdAt"`,
    [first!.id, second!.id],
  );
  expect(audit.map((a) => a.action)).toEqual(
    expect.arrayContaining([
      "report.media.hide",
      "report.edit",
      "report.merge",
      "report.category.create",
      "report.export",
    ]),
  );
  const [ag] = await sql<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs WHERE action = 'agency.create' AND "createdAt" > now() - interval '10 minutes'`,
  );
  expect(ag!.n).toBeGreaterThan(0);

  // Anônimo não vê a foto oculta nem o painel
  await context.clearCookies();
  expect((await page.request.get(`/api/fotos/${key}`)).status()).toBe(404);
  await page.goto("/admin/meu-bairro");
  await expect(page).toHaveURL(/\/entrar/);

  await sql(`DELETE FROM report_categories WHERE slug = $1`, [`teste-${tag}`]);
  await sql(`DELETE FROM public_agencies WHERE name = $1`, [`Órgão Teste ${tag}`]);
});
