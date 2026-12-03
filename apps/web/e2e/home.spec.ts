import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("página inicial", () => {
  test("mostra hero, busca, atalhos, indicadores honestos e feed", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Gravataí mais transparente, participativa e próxima de você.",
    );
    await expect(
      page.getByRole("searchbox", { name: "O que você quer saber sobre Gravataí?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Sugestões de perguntas" }).getByRole("link"),
    ).toHaveCount(5);
    for (const label of [
      "Prefeito",
      "Vereadores",
      "Impostos",
      "Projetos de lei",
      "Licitações",
      "Gastos públicos",
      "Meu bairro",
      "Minha ideia",
    ]) {
      await expect(
        page.locator("#atalhos + ul").getByRole("link", { name: new RegExp(`^${label}`) }),
      ).toBeVisible();
    }
    // Sem integrações validadas, nenhum valor é exibido: só o estado honesto.
    await expect(page.getByText("Aguardando integração validada")).toHaveCount(9);
    await expect(page.getByText("Nenhum acontecimento publicado ainda")).toBeVisible();
  });

  test("sem violações de acessibilidade (WCAG 2.2 AA, axe)", async ({ page }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test("sem rolagem horizontal", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("busca funciona sem JavaScript e responde com honestidade", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox").fill("xyzzy inexistente");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/\/busca\?q=/);
    await expect(page.getByText(/Nada encontrado para “xyzzy inexistente”/)).toBeVisible();
  });

  test("filtros do feed geram URL compartilhável", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Tipo de evento").selectOption("VOTE");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/tipo=VOTE/);
    await expect(page.getByLabel("Tipo de evento")).toHaveValue("VOTE");
  });
});

test.describe("navegação", () => {
  test("menu inferior no celular / menu superior no desktop", async ({ page }, info) => {
    await page.goto("/");
    const mobile = page.getByRole("navigation", { name: "Navegação principal (celular)" });
    const desktop = page.getByRole("navigation", { name: "Navegação principal", exact: true });
    const isMobile = (page.viewportSize()?.width ?? 0) < 1024;
    if (isMobile) {
      await expect(mobile).toBeVisible();
      await expect(mobile.getByRole("link")).toHaveCount(5);
      const box = await mobile.getByRole("link", { name: "Participar" }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(48); // alvo de toque grande
      await mobile.getByRole("link", { name: "Participar" }).click();
      await expect(page).toHaveURL(/\/participacao$/);
    } else {
      await expect(desktop).toBeVisible();
      await desktop.getByRole("link", { name: "Transparência" }).click();
      await expect(page).toHaveURL(/\/transparencia$/);
      await expect(desktop.getByRole("link", { name: "Transparência" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
    info.annotations.push({ type: "viewport", description: JSON.stringify(page.viewportSize()) });
  });

  test("todas as rotas públicas respondem", async ({ request }) => {
    const routes = [
      "/politica",
      "/prefeito",
      "/vereadores",
      "/projetos-de-lei",
      "/impostos",
      "/impostos/simulador",
      "/transparencia",
      "/transparencia/despesas",
      "/licitacoes",
      "/obras",
      "/participacao",
      "/minha-voz",
      "/ideias/nova",
      "/meu-bairro",
      "/indicadores",
      "/comparar-cidades",
      "/ia",
      "/noticias",
      "/sobre",
      "/metodologia",
      "/fontes",
      "/status",
      "/correcoes",
      "/privacidade",
      "/termos",
      "/robots.txt",
      "/sitemap.xml",
      "/manifest.webmanifest",
    ];
    for (const r of routes) {
      const res = await request.get(r);
      expect(res.status(), r).toBe(200);
    }
    expect((await request.get("/rota-que-nao-existe")).status()).toBe(404);
  });

  test("cabeçalhos de segurança", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-powered-by"]).toBeUndefined();
    // CSP com nonce por requisição: scripts nunca com 'unsafe-inline'.
    const script = /script-src ([^;]+)/.exec(h["content-security-policy"] ?? "")?.[1] ?? "";
    expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]{16,}'/);
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("unsafe-inline");
    const again = (await request.get("/")).headers()["content-security-policy"];
    expect(again).not.toBe(h["content-security-policy"]);
  });

  test("canonical: só a inicial aponta para /", async ({ request }) => {
    const home = await (await request.get("/")).text();
    expect(home).toMatch(/<link rel="canonical" href="https?:\/\/[^"/]+\/?"/);
    const contratos = await (await request.get("/contratos")).text();
    expect(contratos).not.toContain('rel="canonical"');
  });

  test("CSP não bloqueia nada nas páginas principais", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (m) => {
      if (/Content Security Policy|Refused to (execute|load)/i.test(m.text()))
        violations.push(m.text());
    });
    for (const path of ["/", "/busca?q=contrato", "/contratos", "/impostos/simulador", "/entrar"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    expect(violations).toEqual([]);
  });
});

test.describe("acessibilidade pessoal", () => {
  // No celular os controles ficam no rodapé; a partir de 640px, no cabeçalho.

  test("aumentar letras e modo escuro persistem", async ({ page }) => {
    await page.goto("/");
    const size = () =>
      page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const before = await size();
    await page.getByRole("button", { name: /Aumentar tamanho das letras/ }).click();
    expect(await size()).toBeGreaterThan(before);
    await page.getByRole("button", { name: "Ativar modo escuro" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await size()).toBeGreaterThan(before);
  });
});

test("páginas institucionais sem violações de acessibilidade", async ({ page }) => {
  for (const path of [
    "/status",
    "/fontes",
    "/sobre",
    "/entrar",
    "/cadastrar",
    "/correcoes",
    "/vereadores",
  ]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations.map((v) => `${path} ${v.id}`)).toEqual([]);
  }
});
