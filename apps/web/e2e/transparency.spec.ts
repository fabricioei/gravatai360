import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Licitações e contratos fictícios carregados pela fixture (e2e/global-setup.ts) só no banco de testes.

test("lista de licitações com filtro por modalidade e indicador de atenção", async ({ page }) => {
  await page.goto("/licitacoes");
  await expect(page.getByText("3 contratações")).toBeVisible();
  await page.getByLabel("Modalidade").selectOption("DISPENSA");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/modalidade=DISPENSA/);
  await expect(page.getByText("1 contratação", { exact: false })).toBeVisible();
  await expect(page.getByText("Contratação direta")).toBeVisible();
  await expect(page.getByText(/lâmpadas LED/)).toHaveCount(0);
});

test("licitação mostra valores, critério do indicador, contrato ligado e fonte", async ({
  page,
}) => {
  await page.goto("/licitacoes?q=l%C3%A2mpadas");
  await page.getByRole("link", { name: /lâmpadas LED para praças/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pregão" })).toBeVisible();
  await expect(page.getByText("R$ 110.000,00")).toBeVisible();
  await expect(page.getByText("Homologado acima do estimado")).toBeVisible();
  await expect(page.getByText(/Não são prova nem indício de irregularidade/)).toBeVisible();
  await expect(
    page.getByText(/Dado oficial do Portal Nacional de Contratações Públicas/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver na fonte oficial" })).toHaveAttribute(
    "href",
    "https://example.org/e2e/pncp",
  );
  await page.getByRole("link", { name: "Contrato E2E-55/2026" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Contrato E2E-55/2026" })).toBeVisible();
  await expect(page.getByText("Valor global mais de 25% acima do inicial")).toBeVisible();
  await expect(page.getByText("Vigência encerrada")).toBeVisible();
  await expect(page.getByText("00.000.000/0002-72")).toBeVisible();
});

test("contratos: vigentes, fornecedor pessoa física sem CPF completo", async ({ page }) => {
  await page.goto("/contratos");
  await expect(page.getByRole("status")).toContainText(/4 contratos\s*R\$\s163\.000,00 no total/);
  await page.getByLabel("Só vigentes").check();
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByRole("status")).toContainText("2 contratos");
  await page.getByRole("link", { name: "E2E Pessoa Fictícia" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Pessoa Fictícia" })).toBeVisible();
  await expect(page.getByText(/Pessoa física \(CPF parcialmente oculto\)/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("456.789");
});

test("contratos e licitações: filtro por órgão e recorte desde uma data", async ({ page }) => {
  await page.goto("/contratos");
  await page.getByLabel("Órgão").selectOption("camara");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/orgao=camara/);
  await expect(page.getByRole("status")).toContainText(/1 contrato\s*R\$\s5\.000,00 no total/);
  await expect(page.getByText(/CM DE GRAVATAÍ/)).toBeVisible();

  await page.goto("/contratos?orgao=prefeitura");
  await expect(page.getByRole("status")).toContainText(/3 contratos\s*R\$\s158\.000,00 no total/);

  // O recorte "desde" vem das páginas do prefeito e dos vereadores e pode ser retirado.
  await page.goto("/contratos?orgao=prefeitura&desde=2026-01-01");
  await expect(page.getByRole("status")).toContainText("2 contratos");
  await expect(page.getByText(/Mostrando registros desde/)).toBeVisible();
  await page.getByRole("link", { name: "Ver todos os períodos" }).click();
  await expect(page.getByRole("status")).toContainText("3 contratos");

  await page.goto("/licitacoes?orgao=camara");
  await expect(page.getByText("Nenhuma contratação encontrada com esses filtros.")).toBeVisible();
  await page.goto("/licitacoes?orgao=prefeitura&desde=2026-01-01");
  await expect(page.getByText("2 contratações")).toBeVisible();
  // Data inválida é ignorada, sem erro.
  await page.goto("/contratos?desde=ontem");
  await expect(page.getByRole("status")).toContainText("4 contratos");
});

test("licitação e contrato do LicitaCon (TCE-RS): fonte, aditivo e portal do órgão só como link", async ({
  page,
}) => {
  await page.goto("/licitacoes?q=escola");
  await page.getByRole("link", { name: /Reforma fictícia de escola infantil/ }).click();
  await expect(
    page.getByText("Concorrência Lei 14.133 Eletrônica · Adjudicação/Homologação · Adjudicado"),
  ).toBeVisible();
  await expect(
    page.getByText(/Dado oficial do LicitaCon, dados abertos do Tribunal de Contas/),
  ).toBeVisible();
  await expect(page.getByText("99901 · 2026 · CCE · 900")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Portal de transparência do órgão (Atende.Net)" }),
  ).toHaveAttribute("href", "https://gravatai.atende.net/");
  await page.getByRole("link", { name: "Contrato 31/2026" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Contrato 31/2026" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Construtora Fictícia Ltda" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aditivos (1)" })).toBeVisible();
  await expect(
    page.getByText(/acréscimo de valor, prazo \(90 dias\) · R\$\s2\.000,00/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver na fonte oficial" })).toHaveAttribute(
    "href",
    "https://example.org/e2e/tce-rs/contrato",
  );
  // O título chega por streaming depois da navegação no cliente; espera para o axe não ver a página sem ele.
  await expect(page).toHaveTitle(/Contrato 31\/2026/);
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test("páginas de transparência sem violações de acessibilidade nem rolagem horizontal", async ({
  page,
}) => {
  for (const path of [
    "/licitacoes",
    "/contratos",
    "/licitacoes?q=bebedouros",
    "/transparencia/receitas",
    "/transparencia/despesas",
    "/transparencia/dividas",
    "/transparencia/servidores",
    "/folha",
    "/comparar-cidades",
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
  const xml = await (await page.request.get("/sitemap.xml")).text();
  expect(xml).toMatch(/\/licitacoes\/c[a-z0-9]+/);
  expect(xml).toMatch(/\/contratos\/c[a-z0-9]+/);
});

test("execução orçamentária mostra linhas oficiais do RREO e exporta CSV", async ({ page }) => {
  await page.goto("/transparencia");
  await page.getByRole("link", { name: /Execução orçamentária/ }).click();
  await expect(
    page.getByRole("heading", { name: "RREO-Anexo 01, 2º bimestre de 2026" }),
  ).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Até o Bimestre (c)" })).toBeVisible();
  await expect(
    table.getByRole("row", { name: /RECEITAS \(EXCETO INTRA-ORÇAMENTÁRIAS\) \(I\)/ }),
  ).toContainText("1.000,50");
  await expect(page.getByRole("link", { name: /Consulta original no SICONFI/ })).toHaveAttribute(
    "href",
    "https://example.org/e2e/siconfi",
  );
  const csv = await page.request.get("/transparencia/execucao-orcamentaria/csv?periodo=2026-2");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body).toContain("rotulo;cod_conta;conta;coluna;valor");
  expect(body).toContain("Até o Bimestre (c);400.25");
  expect(
    (await page.request.get("/transparencia/execucao-orcamentaria/csv?periodo=x")).status(),
  ).toBe(400);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});

test("obras lista contratos de engenharia pela categoria do PNCP", async ({ page }) => {
  await page.goto("/obras");
  await expect(page.getByRole("status")).toContainText("1 contrato");
  await expect(page.getByRole("status")).toContainText("de obras ou serviços de engenharia");
  await expect(page.getByRole("link", { name: "Contrato E2E-56/2025" })).toBeVisible();
  await expect(page.getByText(/Serviços de Engenharia/)).toBeVisible();
});

test("receitas mostram previsto, arrecadado e o mesmo período do ano anterior", async ({
  page,
}) => {
  await page.goto("/transparencia");
  await page.getByRole("link", { name: /Receitas/ }).click();
  await expect(page.getByRole("heading", { name: "Até o 2º bimestre de 2026" })).toBeVisible();
  const resumo = page.locator("dl");
  await expect(resumo).toContainText("R$ 1.200,00");
  await expect(resumo).toContainText("R$ 400,25");
  await expect(resumo).toContainText("33,35%");
  await expect(resumo).toContainText("Mesmo período de 2025: R$ 200,13");
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /^Impostos/ })).toContainText("R$ 120,00");
  await expect(table.getByRole("row", { name: /^Impostos/ })).toContainText("R$ 60,00");
  // O total não se repete na tabela de categorias.
  await expect(table.getByRole("row", { name: /EXCETO INTRA/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /RREO-Anexo 01, 2º bimestre de 2026/ }),
  ).toHaveAttribute("href", "/transparencia/execucao-orcamentaria?anexo=01&periodo=2026-2");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test("gastos públicos por área, com subáreas e todas as colunas", async ({ page }) => {
  await page.goto("/transparencia/despesas");
  await expect(
    page.getByRole("heading", { name: "Por área, até o 2º bimestre de 2026" }),
  ).toBeVisible();
  const areas = page.locator("summary");
  await expect(areas).toHaveCount(3);
  // Ordenado pela dotação atualizada: Saúde (350), Educação (260), Legislativa (55).
  await expect(areas.nth(0)).toContainText("Saúde");
  await expect(areas.nth(0)).toContainText("R$ 350,00");
  await expect(areas.nth(2)).toContainText("Legislativa");
  await areas.nth(0).click();
  const detalhe = page.getByRole("table", { name: /Saúde/ });
  await expect(detalhe.getByRole("columnheader", { name: "DOTAÇÃO INICIAL" })).toBeVisible();
  await expect(detalhe.getByRole("row", { name: /FU10 - Administração Geral/ })).toContainText(
    "R$ 120,00",
  );
  await expect(
    page.getByText("DESPESAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I): R$ 1.100,00"),
  ).toBeVisible();
  const csv = await page.request.get(
    "/transparencia/execucao-orcamentaria/csv?periodo=2026-2&anexo=02",
  );
  expect(await csv.text()).toContain("Saúde;DOTAÇÃO ATUALIZADA (a);350");
  expect(
    (
      await page.request.get("/transparencia/execucao-orcamentaria/csv?periodo=2026-2&anexo=03")
    ).status(),
  ).toBe(400);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test("dívida: último quadrimestre, limites da fonte e evolução por ano", async ({ page }) => {
  await page.goto("/transparencia");
  await page.getByRole("link", { name: /Dívida/ }).click();
  await expect(page.getByRole("heading", { name: "Até o 2º Quadrimestre de 2026" })).toBeVisible();
  const resumo = page.locator("dl");
  await expect(resumo).toContainText("R$ 770,00");
  await expect(resumo).toContainText("No fim do ano anterior: R$ 700,00");
  await expect(resumo).toContainText("55%");
  await expect(resumo).toContainText("Abaixo do limite de alerta e do limite do Senado Federal.");
  const table = page.getByRole("table", { name: /Composição da dívida/ });
  await expect(table.getByRole("row", { name: /^Financiamentos/ })).toContainText("R$ 330,00");
  const evolucao = page.locator("section[aria-labelledby=evolucao] ul");
  await expect(evolucao).toContainText("2025");
  await expect(evolucao).toContainText("Até o 3º Quadrimestre");
  await page.getByText(/Ver o RGF-Anexo 02 completo/).click();
  await expect(page.getByRole("columnheader", { name: "Até o 1º Quadrimestre" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Consulta original no SICONFI/ })).toHaveAttribute(
    "href",
    "https://example.org/e2e/siconfi-rgf",
  );
});

test("servidores: despesa com pessoal de 12 meses, sem dados individuais", async ({ page }) => {
  await page.goto("/transparencia/servidores");
  await expect(
    page.getByRole("heading", { name: "Últimos 12 meses até o 2º quadrimestre de 2026" }),
  ).toBeVisible();
  const resumo = page.locator("dl");
  await expect(resumo).toContainText("R$ 600,00");
  await expect(resumo).toContainText("R$ 500,00");
  await expect(page.locator("section[aria-labelledby=limites] ul")).toContainText(
    "RECEITA CORRENTE LIQUIDA - RCL (IV)",
  );
  await expect(page.locator("section[aria-labelledby=limites] ul")).toContainText("R$ 1.400,00");
  await expect(page.getByText("não dados de cada servidor")).toBeVisible();
});

test("folha: custo mensal da Prefeitura + Câmara e valores por cargo com a lei", async ({
  page,
}) => {
  await page.goto("/folha");
  // Prefeitura 600 + Câmara 24 em 12 meses = 52 por mês.
  const custo = page.locator("section[aria-labelledby=custo]");
  await expect(custo).toContainText("Prefeitura + Câmara");
  await expect(custo).toContainText("R$ 52,0");
  await expect(custo).toContainText("12 meses até agosto de 2026");
  const cargos = page.locator("section[aria-labelledby=cargos]");
  await expect(cargos).toContainText("R$ 28.936,07");
  await expect(cargos).toContainText("R$ 15.272,83");
  await expect(
    cargos.getByRole("link", { name: "Decreto nº 23.891, de 08/01/2026" }).first(),
  ).toHaveAttribute("href", /gravatai\.cespro\.com\.br/);
  await expect(page.locator("section[aria-labelledby=comparar]")).toContainText("11,4×");

  await page.goto("/");
  const home = page.locator("section[aria-labelledby=folha]");
  await expect(home).toContainText("R$ 52,0");
  await home.getByRole("link", { name: /Ver a comparação completa/ }).click();
  await expect(page).toHaveURL(/\/folha$/);
});

test("comparar cidades: por habitante, ordenação e traço quando falta relatório", async ({
  page,
}) => {
  await page.goto("/comparar-cidades");
  await expect(
    page.getByRole("heading", { name: "Ano de 2025, ordenado por receita por habitante" }),
  ).toBeVisible();
  const rows = page.getByRole("table").locator("tbody tr");
  // Receita/hab.: Canoas 6.000, Gravataí 5.000, Portão 4.000.
  await expect(rows.nth(0)).toContainText("Canoas");
  await expect(rows.nth(0)).toContainText("R$ 6.000,00");
  await expect(rows.nth(1)).toContainText("Gravataí");
  await expect(rows.nth(1)).toContainText("R$ 1.000,00"); // saúde/hab.
  await expect(rows.nth(2)).toContainText("Portão");
  await expect(rows.nth(2)).toContainText("—");
  await page.getByRole("link", { name: "Dívida líquida / receita" }).click();
  await expect(page).toHaveURL(/ordem=divida/);
  await expect(rows.nth(0)).toContainText("Gravataí");
  await expect(rows.nth(0)).toContainText("60%");
  await expect(page.getByText("coluna “DOTAÇÃO ATUALIZADA (a)” do RREO")).toBeVisible();
  await expect(page.getByRole("link", { name: /RGF Anexo 02/ })).toHaveCount(2);
});

test("preços acima da referência: alerta vermelho, base de comparação e metodologia", async ({
  page,
}) => {
  await page.goto("/licitacoes");
  const banner = page.getByRole("region", { name: /1 item acima da referência de preço/ });
  await expect(banner).toBeVisible();
  await banner.getByRole("link", { name: /Ver os itens/ }).click();
  await expect(page).toHaveURL(/\/licitacoes\/precos$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Preços acima da referência" }),
  ).toBeVisible();
  // Destaque do topo: (560 − 400) × 40 latas = R$ 6.400 acima da mediana, rotulado como estimativa.
  const custo = page.getByRole("region", { name: /podem custar a mais aos cofres de Gravataí/ });
  await expect(custo).toBeVisible();
  await expect(custo.getByText("R$ 6.400", { exact: true })).toBeVisible();
  await expect(custo.getByText("R$ 22.400")).toBeVisible();
  await expect(custo.getByText("R$ 16.000")).toBeVisible();
  await expect(custo.getByText("1 de 1")).toBeVisible();
  await expect(custo.getByText("Estimativa", { exact: true })).toBeVisible();
  await expect(custo.getByText(/não um prejuízo comprovado/)).toBeVisible();
  await expect(custo.getByText(/quantidade da licitação/)).toBeVisible();
  await expect(page.getByText(/Diferença estimada\./)).toBeVisible();
  // Filtro sem itens: o destaque some.
  await page.goto("/licitacoes/precos?orgao=camara");
  await expect(page.getByRole("region", { name: /custar a mais/ })).toHaveCount(0);
  await page.goto("/licitacoes/precos");
  await expect(page.getByText("Tinta acrílica fosca branca 18 litros (teste)")).toBeVisible();
  await expect(page.getByText("+40% acima da referência")).toBeVisible();
  await expect(page.getByText("5 compras de 5 órgãos")).toBeVisible();
  // Item dentro da referência não aparece na lista.
  await expect(page.getByText(/Massa corrida/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Como a referência é calculada" })).toBeVisible();
  await expect(page.getByText(/Não é prova nem indício de irregularidade/)).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  await page.getByRole("link", { name: /processo E2E-900/ }).click();
  const items = page.getByRole("region", { name: "Itens e preços" });
  await expect(items.getByText("1 item acima da referência de preço")).toBeVisible();
  await items.getByText("Ver as 5 compras usadas na comparação").click();
  await expect(items.getByRole("link", { name: "PCE E2E1/2026" })).toHaveAttribute(
    "href",
    "https://example.org/e2e/licitacon-cidadao/E2E1",
  );
  await expect(items.getByText("+3,3%")).toBeVisible();
  const axeItems = await new AxeBuilder({ page }).analyze();
  expect(axeItems.violations).toEqual([]);
});
