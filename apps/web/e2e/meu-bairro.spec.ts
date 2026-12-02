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

test("formulário de problema é acessível e mantém o texto quando há erro", async ({ page }) => {
  await signUp(page, "Eva Teste", uniqueEmail("bairro"));
  await page.goto("/meu-bairro/novo");
  await a11yAndOverflow(page);
  await page.getByLabel("O que está acontecendo?").fill("Curto");
  await page.getByLabel("Ponto de referência").fill("Rua Fictícia, perto da escola");
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  await expect(page.getByText("Escolha o tipo de problema.")).toBeVisible();
  await expect(page.getByText("Descrição: escreva ao menos 20 caracteres.")).toBeVisible();
  await expect(page.getByLabel("Ponto de referência")).toHaveValue("Rua Fictícia, perto da escola");
});

test("problema com foto: sem EXIF, local aproximado, moderação, apoio, comentário e duplicidade", async ({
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
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.944123, longitude: -50.991987 });

  const authorEmail = uniqueEmail("autor");
  await signUp(page, "Fábio Morador Sobrenome", authorEmail);
  await page.goto("/meu-bairro/novo");
  await page.getByLabel("Tipo de problema").selectOption("POTHOLE");
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Buraco grande no meio da pista, carros desviam pela contramão.");
  await page.getByLabel("Ponto de referência").fill(hint);
  await page.getByRole("button", { name: "Usar minha localização aproximada" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByLabel("Foto (opcional)").setInputFiles({
    name: "buraco.jpg",
    mimeType: "image/jpeg",
    buffer: await photoWithExif(),
  });
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  await page.waitForURL(/\/meu-bairro\/problemas\/[^/?]+\?enviado=1/);
  const reportPath = new URL(page.url()).pathname;
  const reportId = reportPath.split("/").pop()!;

  const [row] = await sql<{ lat: number; lng: number; photoKey: string; status: string }>(
    `SELECT ST_Y(location) AS lat, ST_X(location) AS lng, "photoKey", status FROM citizen_reports WHERE id = $1`,
    [reportId],
  );
  expect(row).toMatchObject({ lat: -29.944, lng: -50.992, status: "UNDER_MODERATION" });
  expect(row!.photoKey).toMatch(/^reports\/[a-f0-9]{32}\.webp$/);
  await expect(page.getByRole("img", { name: /Foto enviada pelo morador/ })).toBeVisible();

  // Antes da moderação: nem a página nem a foto são públicas
  await context.clearCookies();
  expect((await page.goto(reportPath))!.status()).toBe(404);
  expect((await page.request.get(`/api/fotos/${row!.photoKey}`)).status()).toBe(404);

  // Moderação aprova
  const started = new Date();
  await signUpAdminWithMfa(page, context);
  await page.goto("/admin/moderacao");
  await page.getByRole("button", { name: `Aprovar Buraco: ${hint}` }).click();
  await expect(page.getByRole("button", { name: `Aprovar Buraco: ${hint}` })).toHaveCount(0);

  // Foto pública, regravada em WebP e sem os metadados da câmera
  await context.clearCookies();
  const photo = await page.request.get(`/api/fotos/${row!.photoKey}`);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/webp");
  const bytes = await photo.body();
  const meta = await sharp(bytes).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.exif).toBeUndefined();
  expect(bytes.includes(Buffer.from("CameraTeste"))).toBe(false);
  expect(bytes.includes(Buffer.from("ModeloSecreto123"))).toBe(false);

  // Vizinho tenta registrar o mesmo problema perto dali: recebe sugestão de apoiar o existente
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -29.9443, longitude: -50.9921 });
  await signUp(page, "Gina Vizinha", uniqueEmail("vizinha"));
  await page.goto("/meu-bairro/novo");
  await page.getByLabel("Tipo de problema").selectOption("POTHOLE");
  await page
    .getByLabel("O que está acontecendo?")
    .fill("Tem um buraco enorme nessa rua, já furou pneu de vizinho.");
  await page.getByLabel("Ponto de referência").fill("Perto da esquina da Rua Teste");
  await page.getByRole("button", { name: "Usar minha localização aproximada" }).click();
  await expect(page.getByText("Localização aproximada adicionada")).toBeVisible();
  await page.getByRole("button", { name: "Enviar para moderação" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Já existe um registro parecido" });
  await expect(alert).toBeVisible();
  await expect(page.getByLabel("O que está acontecendo?")).toHaveValue(/buraco enorme/);
  await alert.getByRole("link", { name: /Buraco grande no meio da pista/ }).click();
  await page.waitForURL(`**${reportPath}`);

  await page.getByRole("button", { name: /^Apoiar/ }).click();
  await expect(page.getByRole("button", { name: /^Retirar apoio/ })).toBeVisible();
  await expect(page.getByText("1 apoio", { exact: true })).toBeVisible();
  await page.getByLabel("Seu comentário").fill("Passo aqui todo dia, está piorando.");
  await page.getByRole("button", { name: "Comentar" }).click();
  await expect(page.getByText("Comentário enviado.")).toBeVisible();
  await expect(page.getByText("aguardando moderação (só você vê)")).toBeVisible();
  await a11yAndOverflow(page);

  const audit = await sql<{ action: string }>(
    `SELECT action FROM audit_logs WHERE "createdAt" >= $1 AND "entityType" = 'report'`,
    [started],
  );
  expect(audit.map((a) => a.action)).toEqual(["moderation.approve"]);
  const notes = await sql<{ title: string }>(
    `SELECT n.title FROM notifications n JOIN users u ON u.id = n."userId" WHERE u.email = $1`,
    [authorEmail],
  );
  expect(notes.map((n) => n.title)).toEqual(["Seu registro foi aprovado"]);

  // Público vê a lista com o primeiro nome do autor e a foto
  await context.clearCookies();
  await page.goto("/meu-bairro");
  const card = page.getByRole("link", { name: new RegExp(tag) });
  await expect(card).toContainText("por Fábio");
  await expect(page.getByText("Fábio Morador Sobrenome")).toHaveCount(0);
  await a11yAndOverflow(page);
});
