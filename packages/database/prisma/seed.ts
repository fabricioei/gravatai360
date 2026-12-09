/**
 * Seed de referência (seguro para qualquer ambiente):
 *  - Município de Gravataí/RS
 *  - Papéis e permissões (RBAC)
 *  - Registro das fontes públicas a investigar (sem endpoints inventados; saúde = NOT_CONFIGURED)
 *
 * NÃO insere representantes, votações, valores financeiros ou qualquer dado público.
 * Esses dados só entram por coletores validados ou importação manual auditável (Fase 2/3).
 */
import "dotenv/config";
import { PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, ROLES } from "@g360/shared";
import { createPrismaClient } from "../src/client";

const prisma = createPrismaClient();

const SOURCES = [
  {
    slug: "prefeitura-gravatai",
    name: "Portal da Prefeitura de Gravataí",
    publisher: "Prefeitura Municipal de Gravataí",
    kind: "HTML",
    baseUrl: "https://gravatai.rs.gov.br/",
  },
  {
    slug: "prefeitura-gravatai-atende",
    name: "Portal de serviços e transparência da Prefeitura (Atende.Net)",
    publisher: "Prefeitura Municipal de Gravataí",
    kind: "HTML",
    baseUrl: "https://gravatai.atende.net/",
  },
  {
    slug: "camara-gravatai-atende",
    name: "Portal da Câmara Municipal de Gravataí (Atende.Net)",
    publisher: "Câmara Municipal de Gravataí",
    kind: "HTML",
    baseUrl: "https://camaragravatai.atende.net/",
  },
  {
    slug: "legislacao-gravatai",
    name: "Portal de Legislação do Município de Gravataí (CESPRO)",
    publisher: "Prefeitura Municipal de Gravataí",
    kind: "API",
    // Ligado no menu "LEGISLAÇÃO" do site da Prefeitura. robots.txt conferido em 03/12/2026.
    baseUrl: "https://gravatai.cespro.com.br/",
  },
  {
    slug: "pncp",
    name: "Portal Nacional de Contratações Públicas",
    publisher: "Governo Federal",
    kind: "API",
    baseUrl: "https://pncp.gov.br/api/consulta",
    documentationUrl:
      "https://www.gov.br/pncp/pt-br/pncp/manuais/ManualPNCPAPIConsultasVerso1.0.pdf",
  },
  {
    slug: "tce-rs",
    name: "Tribunal de Contas do Estado do RS (LicitaCon, dados abertos)",
    publisher: "TCE-RS",
    kind: "OPEN_DATA",
    baseUrl: "https://dados.tce.rs.gov.br/",
    documentationUrl:
      "https://tcers.tc.br/repo/cex/licitacon/cpt/eValidador_LicitaCon_Manual_Leiaute_1.4.pdf",
  },
  {
    slug: "ibge",
    name: "Instituto Brasileiro de Geografia e Estatística",
    publisher: "IBGE",
    kind: "API",
    // API de agregados (SIDRA) conferida no navegador em 09/12/2026: aberta, sem chave.
    baseUrl: "https://servicodados.ibge.gov.br/api/v3/agregados",
    documentationUrl: "https://servicodados.ibge.gov.br/api/docs/agregados?versao=3",
  },
  {
    slug: "siconfi",
    name: "SICONFI — Tesouro Nacional",
    publisher: "Secretaria do Tesouro Nacional",
    kind: "API",
    baseUrl: "https://apidatalake.tesouro.gov.br/ords/siconfi/tt",
    documentationUrl: "https://apidatalake.tesouro.gov.br/docs/siconfi/",
  },
  {
    slug: "tse-dados-abertos",
    name: "Portal de Dados Abertos do TSE",
    publisher: "Tribunal Superior Eleitoral",
    kind: "OPEN_DATA",
    baseUrl: "https://dadosabertos.tse.jus.br/",
  },
] as const;

/**
 * Tarefas de coleta (Fase 3). Nascem DESLIGADAS: são ligadas no painel depois da coleta de teste
 * no VPS (docs/VALIDACAO-VPS-FASE3.md). O seed nunca liga, desliga nem apaga uma tarefa existente.
 */
const JOBS = [
  {
    source: "pncp",
    name: "pncp.contratacoes",
    agent: "licitacoes",
    intervalSeconds: 6 * 3600,
    config: { collector: "pncp.contratacoes", ibgeCode: "4309209", startDate: "2025-01-01" },
  },
  {
    source: "pncp",
    name: "pncp.contratos",
    agent: "licitacoes",
    intervalSeconds: 6 * 3600,
    config: {
      collector: "pncp.contratos",
      ibgeCode: "4309209",
      startDate: "2025-01-01",
      // CNPJ do MUNICIPIO DE GRAVATAI conferido no cadastro de órgãos do PNCP
      // (GET https://pncp.gov.br/api/pncp/v1/orgaos/87890992000158, validado=true).
      // Os demais órgãos (Câmara, autarquias) são descobertos nas contratações.
      cnpjsBase: ["87890992000158"],
    },
  },
  {
    source: "tce-rs",
    name: "tcers.licitacon.licitacoes",
    agent: "licitacoes",
    // O TCE-RS atualiza os arquivos por órgão uma vez por semana.
    intervalSeconds: 24 * 3600,
    config: { collector: "tcers.licitacon.licitacoes", ibgeCode: "4309209", cidade: "Gravataí" },
  },
  {
    source: "tce-rs",
    name: "tcers.licitacon.contratos",
    agent: "licitacoes",
    intervalSeconds: 24 * 3600,
    config: { collector: "tcers.licitacon.contratos", ibgeCode: "4309209", cidade: "Gravataí" },
  },
  {
    source: "tce-rs",
    name: "tcers.licitacon.precos",
    agent: "licitacoes",
    // Lê ~460 MB dos consolidados estaduais (só item.csv e licitacao.csv): uma vez por semana basta.
    // Rodar depois de tcers.licitacon.licitacoes (os itens de Gravataí precisam estar gravados).
    intervalSeconds: 7 * 24 * 3600,
    config: { collector: "tcers.licitacon.precos", ibgeCode: "4309209", cidade: "Gravataí" },
  },
  {
    source: "siconfi",
    name: "siconfi.rreo",
    agent: "financeiro",
    intervalSeconds: 24 * 3600,
    config: { collector: "siconfi.rreo", ibgeCode: "4309209" },
  },
  {
    source: "siconfi",
    name: "siconfi.rgf",
    agent: "financeiro",
    intervalSeconds: 24 * 3600,
    config: { collector: "siconfi.rgf", ibgeCode: "4309209", periodicidade: "Q" },
  },
  {
    source: "siconfi",
    name: "siconfi.comparativo",
    agent: "financeiro",
    // Fechamentos anuais mudam pouco (retificações); uma vez por semana basta.
    intervalSeconds: 7 * 24 * 3600,
    config: { collector: "siconfi.comparativo", ibgeCode: "4309209" },
  },
  {
    source: "siconfi",
    name: "siconfi.dca",
    agent: "financeiro",
    // Declaração anual; retificações são raras.
    intervalSeconds: 7 * 24 * 3600,
    config: { collector: "siconfi.dca", ibgeCode: "4309209" },
  },
  {
    source: "legislacao-gravatai",
    name: "cespro.legislacao",
    agent: "legislativo",
    // Diária lê as primeiras páginas; a cada 7 dias relê tudo (~700 pedidos, 1 a cada 3 s) para
    // atualizar revogações de normas antigas.
    intervalSeconds: 24 * 3600,
    config: { collector: "cespro.legislacao", ibgeCode: "4309209", cdMunicipio: "7545" },
  },
  {
    source: "ibge",
    name: "ibge.agregados",
    agent: "indicadores",
    // Estimativas saem uma vez por ano (agosto) e o PIB municipal em dezembro: semanal basta.
    intervalSeconds: 7 * 24 * 3600,
    config: { collector: "ibge.agregados", ibgeCode: "4309209" },
  },
  {
    source: "prefeitura-gravatai-atende",
    name: "atende.despesas",
    agent: "financeiro",
    // API oficial de dados abertos (robots.txt permite /api; Crawl-delay 10 s). Valores acumulados no
    // ano: relê o exercício anterior e o atual. startYear define até onde a primeira carga volta.
    intervalSeconds: 24 * 3600,
    config: { collector: "atende.despesas", ibgeCode: "4309209", startYear: 2023 },
  },
  {
    source: "prefeitura-gravatai-atende",
    name: "atende.pessoal",
    agent: "financeiro",
    // Lê todas as páginas, 1 a cada 10 s; só grava totais (sem nomes). Semanal basta.
    intervalSeconds: 7 * 24 * 3600,
    config: { collector: "atende.pessoal", ibgeCode: "4309209" },
  },
] as const;

async function main() {
  const municipality = await prisma.municipality.upsert({
    where: { slug: "gravatai" },
    update: {},
    // Código IBGE conferido na API de localidades do IBGE em 03/12/2026.
    create: { ibgeCode: "4309209", name: "Gravataí", slug: "gravatai", state: "RS" },
  });

  for (const key of ROLES) {
    await prisma.role.upsert({
      where: { key },
      update: { label: ROLE_LABELS[key] },
      create: { key, label: ROLE_LABELS[key] },
    });
  }
  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
  }
  await prisma.rolePermission.deleteMany({});
  await prisma.rolePermission.createMany({
    data: ROLES.flatMap((roleKey) =>
      [...ROLE_PERMISSIONS[roleKey]].map((permissionKey) => ({ roleKey, permissionKey })),
    ),
  });

  for (const s of SOURCES) {
    await prisma.publicSource.upsert({
      where: { slug: s.slug },
      update: {
        name: s.name,
        baseUrl: s.baseUrl,
        documentationUrl: "documentationUrl" in s ? s.documentationUrl : undefined,
      },
      create: {
        ...s,
        municipalityId: ["pncp", "tce-rs", "ibge", "siconfi", "tse-dados-abertos"].includes(s.slug)
          ? null
          : municipality.id,
        health: "NOT_CONFIGURED",
        notes:
          "Fonte registrada para investigação. Disponibilidade, termos de uso e cobertura ainda não validados.",
      },
    });
  }

  for (const j of JOBS) {
    const source = await prisma.publicSource.findUniqueOrThrow({ where: { slug: j.source } });
    const existing = await prisma.collectionJob.findUnique({
      where: { sourceId_name: { sourceId: source.id, name: j.name } },
      select: { config: true },
    });
    // Tarefa já existente: só acrescenta chaves novas do modelo; nunca sobrescreve
    // o que foi ajustado no painel (cursor, datas, habilitação etc.).
    const current = (existing?.config as Record<string, unknown> | null) ?? {};
    const merged = { ...j.config, ...current };
    await prisma.collectionJob.upsert({
      where: { sourceId_name: { sourceId: source.id, name: j.name } },
      update: Object.keys(merged).length > Object.keys(current).length ? { config: merged } : {},
      create: {
        sourceId: source.id,
        name: j.name,
        agent: j.agent,
        intervalSeconds: j.intervalSeconds,
        enabled: false,
        config: j.config,
      },
    });
  }

  console.warn(
    `Seed concluído: município ${municipality.name}, ${ROLES.length} papéis, ${PERMISSIONS.length} permissões, ${SOURCES.length} fontes, ${JOBS.length} tarefas de coleta (desligadas).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
