import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signUp, signUpAdminWithMfa, sql, uniqueEmail } from "./helpers";

// Dados fictícios carregados pela fixture (e2e/global-setup.ts) apenas no banco de testes.

test.describe("páginas legislativas públicas", () => {
  test("lista de vereadores com busca e filtro por partido", async ({ page }) => {
    await page.goto("/vereadores");
    await expect(page.getByRole("status")).toContainText("2 vereadores");
    await expect(page.getByRole("status")).toContainText("de 2 em exercício");
    await page.getByLabel("Partido").selectOption("PFB");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/partido=PFB/);
    await expect(page.getByRole("status")).toContainText("1 vereador");
    await expect(page.getByRole("status")).toContainText("de 2 em exercício");
    await expect(
      page
        .locator('ul[aria-label="Vereadores em exercício"]')
        .getByRole("link", { name: /Vereador Teste Beta/ }),
    ).toBeVisible();
    await expect(
      page
        .locator('ul[aria-label="Vereadores em exercício"]')
        .getByRole("link", { name: /Vereadora Teste Alfa/ }),
    ).toHaveCount(0);
  });

  test("vereadores mostram os votos da eleição e podem ser ordenados por eles", async ({
    page,
  }) => {
    await page.goto("/vereadores");
    const names = page.locator('ul[aria-label="Vereadores em exercício"] a');
    // A ordem alfabética depende da collation do banco; aqui só importa que os votos aparecem.
    await expect(
      page
        .locator('ul[aria-label="Vereadores em exercício"]')
        .getByRole("link", { name: /Vereador Teste Beta/ }),
    ).toContainText("2.300 votos em 2024");
    await page.getByLabel("Ordem").selectOption("votos");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/ordem=votos/);
    await expect(names.first()).toContainText("Vereador Teste Beta");
    await expect(names.first()).toContainText("2.300 votos em 2024");
    await expect(names.nth(1)).toContainText("Vereadora Teste Alfa");
    await expect(names.nth(1)).toContainText("1.500 votos em 2024");

    await page.goto("/representantes/vereadora-teste-alfa");
    const eleicao = page.locator("section", {
      has: page.getByText("Eleição de 2024", { exact: true }),
    });
    await expect(eleicao.getByText("Eleito por quociente partidário")).toBeVisible();
    await expect(eleicao.getByText("1.500")).toBeVisible();
    await expect(eleicao.getByText("90111")).toBeVisible();
    await expect(eleicao.getByText(/R\$\s?120\.000,00 em 2 bens/)).toBeVisible();
    await expect(eleicao.getByRole("link", { name: /Conjunto de dados do TSE/ })).toBeVisible();
  });

  test("perfil mostra mandato, contato verificado, presença e votos com fonte", async ({
    page,
  }) => {
    await page.goto("/vereadores");
    await page
      .locator('ul[aria-label="Vereadores em exercício"]')
      .getByRole("link", { name: /Vereadora Teste Alfa/ })
      .click();
    await expect(page).toHaveURL(/\/representantes\/vereadora-teste-alfa$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Vereadora Teste Alfa" }),
    ).toBeVisible();
    await expect(page.getByText("alfa@example.org")).toBeVisible();
    await expect(page.getByText(/Verificado em 30 de novembro de 2026/)).toBeVisible();
    // Comparecimento: presente em 1 de 2 sessões, com a ausência justificada separada e a fonte de cada sessão
    const presenca = page.locator("#comparecimento");
    await expect(presenca.getByText("50%")).toBeVisible();
    await expect(presenca.getByText("1 de 2")).toBeVisible();
    await expect(
      presenca.getByText(/Período coberto: de 10 de março de 2026 a 17 de março de 2026/),
    ).toBeVisible();
    await expect(presenca.getByText("Ausência justificada", { exact: true })).toBeVisible();
    await expect(
      presenca.getByRole("link", { name: /Registro da sessão/ }).first(),
    ).toHaveAttribute("href", "https://example.org/e2e/sessao-2");
    const votes = page.locator("#votos");
    await expect(votes.getByRole("link", { name: "PL 10/2026" })).toBeVisible();
    await expect(votes.getByText("Favorável", { exact: true })).toBeVisible();
    // Datas sem hora não "voltam" um dia no fuso de Brasília
    await expect(votes.getByText(/10 de março de 2026/)).toBeVisible();
    await expect(page.getByRole("link", { name: /registro oficial/ }).first()).toHaveAttribute(
      "href",
      "https://example.org/e2e",
    );
  });

  test("projeto mostra votação nominal, autoria e documentos", async ({ page }) => {
    await page.goto("/projetos-de-lei?q=ilumina%C3%A7%C3%A3o");
    await expect(page.getByText("1 projeto")).toBeVisible();
    await page.getByRole("link", { name: /PL 10\/2026/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "PL 10/2026" })).toBeVisible();
    const placar = page.locator("section", {
      has: page.getByRole("heading", { name: "Placar oficial" }),
    });
    await expect(placar).toContainText("Resultado: Aprovado");
    await expect(placar.getByRole("img", { name: /Favorável 1, Contrário 1/ })).toBeVisible();
    const votos = page.locator("section", {
      has: page.getByRole("heading", { name: "Como cada vereador votou" }),
    });
    await expect(
      votos.getByRole("link", { name: "Vereador Teste Beta", exact: true }),
    ).toBeVisible();
    // Filtro por voto e busca por nome, sem recarregar a página.
    await votos.getByRole("button", { name: /Contrários/ }).click();
    await expect(votos.getByText("1 de 2 vereadores")).toBeVisible();
    await votos.getByRole("button", { name: /Todos/ }).click();
    await votos.getByLabel("Buscar vereador pelo nome").fill("alfa");
    await expect(votos.getByRole("link", { name: "Vereador Teste Beta", exact: true })).toHaveCount(
      0,
    );
    await votos.getByRole("button", { name: "Lista" }).click();
    await expect(
      votos.getByRole("link", { name: "Vereadora Teste Alfa", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Tramitação" }).getByText("Votado em plenário"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Texto do projeto" })).toBeVisible();
  });

  test("vereadores: comparativo de presença com período e ausências separadas", async ({
    page,
  }) => {
    await page.goto("/vereadores");
    const tabela = page.locator("#presenca");
    await expect(
      tabela.getByText(/Período coberto: de 10 de março de 2026 a 17 de março de 2026/),
    ).toBeVisible();
    const alfa = tabela.getByRole("row", { name: /Vereadora Teste Alfa/ });
    await expect(alfa.getByRole("cell").nth(0)).toHaveText("50%");
    await expect(alfa.getByRole("cell").nth(1)).toHaveText("1 de 2");
    await expect(alfa.getByRole("cell").nth(2)).toHaveText("1");
    await expect(alfa.getByRole("cell").nth(3)).toHaveText("0");
    const beta = tabela.getByRole("row", { name: /Vereador Teste Beta/ });
    await expect(beta.getByRole("cell").nth(3)).toHaveText("1");
    await beta.getByRole("link", { name: "Vereador Teste Beta", exact: true }).click();
    await expect(page).toHaveURL(/\/representantes\/vereador-teste-beta#comparecimento$/);
    await expect(
      page.locator("#comparecimento").getByText("Ausente, sem justificativa registrada"),
    ).toBeVisible();
  });

  test("vereadores: contratações da Câmara na legislatura, por órgão e período", async ({
    page,
  }) => {
    await page.goto("/vereadores");
    const section = page.getByRole("region", { name: "Contratações da Câmara nesta legislatura" });
    await expect(
      section.getByText(/desde 1º? de janeiro de 2025|desde 01\/01\/2025/),
    ).toBeVisible();
    await expect(section.getByText(/R\$\s5\.000,00/)).toBeVisible();
    await expect(section.getByText(/não indica responsabilidade individual/)).toBeVisible();
    await section.getByRole("link", { name: "Ver os contratos" }).click();
    await expect(page).toHaveURL(/\/contratos\?orgao=camara&desde=2025-01-01/);
    await expect(page.getByRole("status")).toContainText(/1 contrato\s*R\$\s5\.000,00 no total/);
  });

  test("foto oficial: aparece no perfil com a origem e só é servida enquanto um perfil a usa", async ({
    page,
    request,
  }) => {
    await page.goto("/representantes/vereadora-teste-alfa");
    const photo = page.getByRole("img", { name: "Foto oficial de Vereadora Teste Alfa" });
    await expect(photo).toBeVisible();
    // A imagem é decodificada de fato pelo navegador (não basta a resposta 200).
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.getByRole("link", { name: /Origem da foto/ })).toHaveAttribute(
      "href",
      "https://example.org/e2e/fotos",
    );
    const res = await request.get((await photo.getAttribute("src"))!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/webp");
    // Chave que nenhum perfil usa: não encontrada, mesmo com formato válido.
    const other = await request.get(
      "/api/fotos/representantes/ffffffffffffffffffffffffffffffff.webp",
    );
    expect(other.status()).toBe(404);
  });

  test("prefeito sem dados publicados mostra estado vazio honesto", async ({ page }) => {
    await page.goto("/prefeito");
    await expect(
      page.getByRole("heading", { name: /Ainda não há dados do Executivo/ }),
    ).toBeVisible();
  });

  test("sem violações de acessibilidade e sem rolagem horizontal", async ({ page }) => {
    for (const path of [
      "/vereadores",
      "/representantes/vereadora-teste-alfa",
      "/projetos-de-lei",
      "/prefeito",
    ]) {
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

  test("sitemap inclui perfis e projetos publicados", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/representantes/vereadora-teste-alfa");
    expect(xml).toContain("/projetos-de-lei/pl-10-2026"); // link legível
    expect(xml).toContain("/camara/sessoes/2026-03-10");
  });
});

test("cidadão acompanha e deixa de acompanhar um vereador", async ({ page }) => {
  await page.goto("/representantes/vereador-teste-beta");
  await page.getByRole("button", { name: /Acompanhar/ }).click();
  await expect(page).toHaveURL(/\/entrar\?retorno=%2Frepresentantes%2Fvereador-teste-beta/);

  await signUp(page, "Carla Cidadã", uniqueEmail("segue"));
  await page.goto("/representantes/vereador-teste-beta");
  await page.getByRole("button", { name: /^Acompanhar/ }).click();
  await expect(page.getByRole("button", { name: /Deixar de acompanhar/ })).toBeVisible();
  await page.goto("/perfil");
  await expect(page.getByRole("link", { name: "Vereador Teste Beta", exact: true })).toBeVisible();
  await page.goto("/representantes/vereador-teste-beta");
  await page.getByRole("button", { name: /Deixar de acompanhar/ }).click();
  await expect(page.getByRole("button", { name: /^Acompanhar/ })).toBeVisible();
});

test("editor importa arquivo (simulação, aplicação) e publica projeto com auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  const id = `e2e-admin-${Date.now()}`;
  const file = {
    format: "g360.legislativo/v1",
    source: {
      description: `Lote E2E ${id}`,
      url: "https://example.org/e2e",
      retrievedAt: "2026-12-01",
    },
    projects: [
      {
        externalId: id,
        kind: "PR",
        number: Number(String(Date.now()).slice(-6)),
        year: 2026,
        summary: `Resolução fictícia ${id}`,
        stage: "FILED",
        sourceUrl: "https://example.org/e2e",
        authors: [{ name: "Mesa Diretora" }],
      },
    ],
  };

  await page.goto("/admin/importacao");
  const apply = page.getByRole("button", { name: "2. Aplicar importação" });
  await page.getByLabel(/Arquivo JSON/).setInputFiles({
    name: "lote.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "1. Simular" }).click();
  await expect(page.getByText("Resultado da simulação")).toBeVisible();
  expect(
    await sql(`SELECT 1 FROM legislative_projects WHERE "externalId" = $1`, [id]),
  ).toHaveLength(0);
  await apply.click();
  await expect(page.getByText("Gravado e auditado")).toBeVisible();

  // Não aparece no site antes de publicar
  const [row] = await sql<{ id: string }>(
    `SELECT id FROM legislative_projects WHERE "externalId" = $1 AND status = 'AWAITING_REVIEW'`,
    [id],
  );
  expect(row).toBeTruthy();
  expect((await page.request.get(`/projetos-de-lei/${row!.id}`)).status()).toBe(404);

  await page.goto("/admin/projetos?status=AWAITING_REVIEW");
  await page
    .getByRole("button", { name: new RegExp(`Publicar.*PR .*/2026`) })
    .first()
    .click();
  await expect(page.getByText(`Resolução fictícia ${id}`)).toHaveCount(0); // saiu do filtro
  expect((await page.request.get(`/projetos-de-lei/${row!.id}`)).status()).toBe(200);
  const audit = await sql(
    `SELECT 1 FROM audit_logs WHERE action = 'project.status.published' AND "entityId" = $1`,
    [row!.id],
  );
  expect(audit).toHaveLength(1);

  // Arquivo inválido é recusado com explicação
  await page.goto("/admin/importacao");
  await page.getByLabel(/Arquivo JSON/).setInputFiles({
    name: "ruim.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ ...file, source: { ...file.source, url: "http://inseguro" } }),
    ),
  });
  await page.getByRole("button", { name: "1. Simular" }).click();
  await expect(page.getByText("O arquivo tem problemas")).toBeVisible();
});

test("editor publica em lote as matérias aguardando revisão, com confirmação e auditoria", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  const id = `e2e-lote-${Date.now()}`;
  const base = Number(String(Date.now()).slice(-6));
  const file = {
    format: "g360.legislativo/v1",
    source: {
      description: `Lote E2E ${id}`,
      url: "https://example.org/e2e",
      retrievedAt: "2026-12-01",
    },
    projects: [0, 1].map((i) => ({
      externalId: `${id}-${i}`,
      kind: "PR",
      number: base + i + 1000000,
      year: 2026,
      summary: `Matéria em lote ${id} número ${i}`,
      stage: "FILED",
      sourceUrl: "https://example.org/e2e",
      authors: [{ name: "Mesa Diretora" }],
    })),
  };
  await page.goto("/admin/importacao");
  await page.getByLabel(/Arquivo JSON/).setInputFiles({
    name: "lote.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.getByRole("button", { name: "1. Simular" }).click();
  await expect(page.getByText("Resultado da simulação")).toBeVisible();
  await page.getByRole("button", { name: "2. Aplicar importação" }).click();
  await expect(page.getByText("Gravado e auditado")).toBeVisible();

  // A busca restringe o lote às duas matérias deste teste
  await page.goto(`/admin/projetos?q=${encodeURIComponent(id)}`);
  await page.getByText("Publicar em lote: 2 matérias aguardando revisão").click();
  const publish = page.getByRole("button", { name: "Publicar 2 matérias" });
  await publish.click(); // sem a caixa marcada o navegador não envia
  await expect(page).not.toHaveURL(/lote=/);
  await page.getByLabel(/Conferi as fontes/).check();
  await publish.click();
  await expect(page).toHaveURL(/lote=2/);
  await expect(page.getByRole("status")).toContainText("2 itens publicados");

  const rows = await sql<{ id: string; status: string }>(
    `SELECT id, status FROM legislative_projects WHERE "externalId" LIKE $1`,
    [`${id}-%`],
  );
  expect(rows.map((r) => r.status)).toEqual(["PUBLISHED", "PUBLISHED"]);
  for (const r of rows) {
    expect((await page.request.get(`/projetos-de-lei/${r.id}`)).status()).toBe(200);
    const audit = await sql(
      `SELECT 1 FROM audit_logs WHERE action = 'project.status.published' AND "entityId" = $1 AND after->>'batch' = 'true'`,
      [r.id],
    );
    expect(audit).toHaveLength(1);
  }
});

test("editor grava apresentação com fonte da Wikipédia: volta para revisão e o perfil diz que não é oficial", async ({
  page,
  context,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) < 640,
    "fluxo administrativo validado em telas ≥ 640px",
  );
  await signUpAdminWithMfa(page, context);
  const [rep] = await sql<{ id: string }>(
    `SELECT id FROM representatives WHERE slug = 'ex-vereador-teste-gama'`,
  );
  const text = `Texto fictício de apresentação ${Date.now()}.`;
  await page.goto(`/admin/representantes/${rep!.id}`);
  await page.getByLabel("Apresentação").fill(text);
  await page.getByLabel("Endereço da fonte").fill("https://pt.wikipedia.org/wiki/Exemplo");
  await page.getByRole("button", { name: "Salvar apresentação" }).click();
  await expect(page.getByText(text).first()).toBeVisible();
  const [row] = await sql<{ status: string }>(`SELECT status FROM representatives WHERE id = $1`, [
    rep!.id,
  ]);
  expect(row!.status).toBe("AWAITING_REVIEW");
  expect(
    await sql(
      `SELECT 1 FROM audit_logs WHERE action = 'representative.bio.update' AND "entityId" = $1`,
      [rep!.id],
    ),
  ).not.toHaveLength(0);

  // Fora do ar até a revisão; depois de publicar, o perfil mostra o texto e o aviso da fonte.
  expect((await page.request.get("/representantes/ex-vereador-teste-gama")).status()).toBe(404);
  await sql(`UPDATE representatives SET status = 'PUBLISHED' WHERE id = $1`, [rep!.id]);
  await page.goto("/representantes/ex-vereador-teste-gama");
  await expect(page.getByText(text)).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Fonte: Wikipédia \(não oficial\)/ }),
  ).toHaveAttribute("href", "https://pt.wikipedia.org/wiki/Exemplo");
});
