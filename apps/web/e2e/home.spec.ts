import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("página inicial", () => {
  test("mostra hero, busca, atalhos, indicadores honestos e feed", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Veja as contas da Prefeitura. Mostre os problemas do seu bairro.",
    );
    // As duas ideias do portal já na abertura: as contas da Prefeitura e o problema do bairro.
    const hero = page.getByRole("region", { name: /Veja as contas da Prefeitura/ });
    await expect(hero.getByRole("link", { name: "Ver as contas da Prefeitura" })).toHaveAttribute(
      "href",
      "/transparencia",
    );
    await expect(hero.getByRole("link", { name: "Mostrar um problema" })).toHaveAttribute(
      "href",
      "/meu-bairro/novo",
    );
    // O bairro tem seção própria, com o convite para registrar e o caminho para o mapa.
    const bairro = page.getByRole("region", { name: "O que os moradores mostram nos bairros" });
    await expect(bairro.getByRole("link", { name: "Ver no mapa" })).toHaveAttribute(
      "href",
      "/meu-bairro?visao=mapa#ocorrencias",
    );
    await expect(
      page.getByRole("searchbox", { name: "O que você quer saber sobre Gravataí?" }),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Sugestões de perguntas" }).getByRole("link"),
    ).toHaveCount(5);
    for (const label of [
      "Dar minha opinião",
      "Onde o dinheiro é gasto",
      "Vereadores",
      "Prefeito",
      "Compras da Prefeitura",
      "Meus impostos",
      "Problema no bairro",
      "Tenho uma ideia",
    ]) {
      await expect(
        page.locator("#atalhos + ul").getByRole("link", { name: new RegExp(`^${label}`) }),
      ).toBeVisible();
    }
    // "Últimas da cidade" traz o maior preço acima da referência (fixture), com a ressalva sempre à vista.
    const agora = page.getByRole("region", { name: "Últimas da cidade" });
    await expect(agora.getByText("+40% acima da referência")).toBeVisible();
    await expect(
      agora.getByRole("heading", { name: "Tinta acrílica fosca branca 18 litros (teste)" }),
    ).toBeVisible();
    await expect(agora.getByText(/não é prova de irregularidade/)).toBeVisible();
    await expect(
      agora.getByRole("link", { name: "Ver o item acima da referência" }),
    ).toHaveAttribute("href", "/licitacoes/precos");
    // Contas da cidade: números lidos dos relatórios oficiais (fixture), cada um com página e fonte.
    const contas = page.getByRole("list", { name: "Contas da cidade" });
    await expect(contas.getByRole("listitem")).toHaveCount(4);
    for (const [label, href, fonte] of [
      ["Orçado no ano", "/transparencia/despesas", "RREO Anexo 02"],
      ["Dívida líquida", "/transparencia/dividas", "RGF Anexo 02"],
      ["IPTU arrecadado", "/impostos/iptu", "DCA Anexo I-C"],
      ["ISS arrecadado", "/impostos/iss", "DCA Anexo I-C"],
    ] as const) {
      const item = contas.getByRole("listitem").filter({ hasText: label });
      await expect(item.getByRole("link", { name: `Ver detalhes: ${label}` })).toHaveAttribute(
        "href",
        href,
      );
      await expect(item.getByRole("link", { name: new RegExp(`^Fonte: ${fonte}`) })).toBeVisible();
    }
    await expect(contas).toContainText(
      "Até o 2º quadrimestre de 2026 · 55% da receita corrente líquida",
    );
    await expect(page.getByText(/ainda não foram conferidos na fonte oficial/)).toHaveCount(0);
    // Sem itens no feed editorial, a linha do tempo mostra os registros oficiais da central.
    await expect(page.getByRole("link", { name: "Ver todas as atualizações" })).toHaveAttribute(
      "href",
      "/noticias",
    );
  });

  test("sem violações de acessibilidade (WCAG 2.2 AA, axe)", async ({ page }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test("com movimento ligado, a entrada termina com tudo visível e clicável", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveCSS("opacity", "1");
    await expect(page.getByRole("searchbox")).toBeEditable();
    // O GSAP assumiu o movimento e os números do placar terminam no valor publicado.
    await expect(page.locator("html")).toHaveClass(/motion-ready/);
  });

  test("sem rolagem horizontal", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Os ícones do cabeçalho cabem dentro da margem da página. Em 320px eles invadiam a margem
    // e, com fontes um pouco mais largas, empurravam a página para o lado.
    // Espera a sessão carregar: o botão da conta só aparece depois disso.
    await expect(page.locator("header").getByRole("link", { name: "Entrar" })).toBeVisible();
    const intrusion = await page.evaluate(() => {
      const row = document.querySelector("header .container-page")!;
      const limit =
        row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
      const right = Math.max(
        ...[...row.querySelectorAll("a, button")].map((e) => e.getBoundingClientRect().right),
      );
      return right - limit;
    });
    expect(intrusion).toBeLessThanOrEqual(0.5);
  });

  test("busca funciona sem JavaScript e responde com honestidade", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox").fill("xyzzy inexistente");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/\/busca\?q=/);
    await expect(page.getByText(/Nada encontrado para “xyzzy inexistente”/)).toBeVisible();
  });

  test("filtros do feed geram URL compartilhável", async ({ page }) => {
    // Os filtros aparecem quando há itens no feed ou um filtro ativo.
    await page.goto("/?tipo=LAW");
    await expect(page.getByText("Nenhum acontecimento publicado ainda")).toBeVisible();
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
      const box = await mobile.getByRole("link", { name: "Opinar" }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(48); // alvo de toque grande
      await mobile.getByRole("link", { name: "Opinar" }).click();
      await expect(page).toHaveURL(/\/participacao$/);
      // "Menu" abre o mapa completo, com busca no topo
      await mobile.getByRole("link", { name: "Menu" }).click();
      await expect(page).toHaveURL(/\/menu$/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tudo no Gravataí360");
      await expect(page.getByRole("searchbox")).toBeVisible();
    } else {
      await expect(desktop).toBeVisible();
      await desktop.getByRole("link", { name: "Dinheiro público" }).click();
      await expect(page).toHaveURL(/\/transparencia$/);
      await expect(desktop.getByRole("link", { name: "Dinheiro público" })).toHaveAttribute(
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
      "/impostos/iptu",
      "/impostos/iptu/o-que-muda",
      "/impostos/iptu/planta",
      "/impostos/itbi",
      "/transparencia",
      "/transparencia/despesas",
      "/licitacoes",
      "/obras",
      "/participacao",
      "/menu",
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
    // O botão só responde depois da hidratação: repete o clique até surtir efeito.
    await expect(async () => {
      await page.getByRole("button", { name: /Aumentar tamanho das letras/ }).click();
      expect(await size()).toBeGreaterThan(before);
    }).toPass();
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
    "/menu",
  ]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations.map((v) => `${path} ${v.id}`)).toEqual([]);
  }
});
