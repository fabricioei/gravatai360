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
  await expect(page.getByText(/3 contratos · R\$\s158\.000,00 no total/)).toBeVisible();
  await page.getByLabel("Só vigentes").check();
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText(/2 contratos ·/)).toBeVisible();
  await page.getByRole("link", { name: "E2E Pessoa Fictícia" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Pessoa Fictícia" })).toBeVisible();
  await expect(page.getByText(/Pessoa física \(CPF parcialmente oculto\)/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("456.789");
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
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test("páginas de transparência sem violações de acessibilidade nem rolagem horizontal", async ({
  page,
}) => {
  for (const path of ["/licitacoes", "/contratos", "/licitacoes?q=bebedouros"]) {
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
  await expect(table.getByRole("columnheader", { name: "RECEITAS REALIZADAS" })).toBeVisible();
  await expect(
    table.getByRole("row", { name: /RECEITAS \(EXCETO INTRA\) FICTÍCIAS/ }),
  ).toContainText("1.000,50");
  await expect(page.getByRole("link", { name: /Consulta original no SICONFI/ })).toHaveAttribute(
    "href",
    "https://example.org/e2e/siconfi",
  );
  const csv = await page.request.get("/transparencia/execucao-orcamentaria/csv?periodo=2026-2");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body).toContain("rotulo;cod_conta;conta;coluna;valor");
  expect(body).toContain("RECEITAS REALIZADAS;400.25");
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
  await expect(page.getByText("1 contrato de obras ou engenharia")).toBeVisible();
  await expect(page.getByRole("link", { name: "Contrato E2E-56/2025" })).toBeVisible();
  await expect(page.getByText(/Serviços de Engenharia/)).toBeVisible();
});
