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
    slug: "pncp",
    name: "Portal Nacional de Contratações Públicas",
    publisher: "Governo Federal",
    kind: "API",
    baseUrl: "https://pncp.gov.br/",
  },
  {
    slug: "tce-rs",
    name: "Tribunal de Contas do Estado do RS",
    publisher: "TCE-RS",
    kind: "OPEN_DATA",
    baseUrl: "https://tcers.tc.br/",
  },
  {
    slug: "ibge",
    name: "Instituto Brasileiro de Geografia e Estatística",
    publisher: "IBGE",
    kind: "API",
    baseUrl: "https://www.ibge.gov.br/",
  },
  {
    slug: "siconfi",
    name: "SICONFI — Tesouro Nacional",
    publisher: "Secretaria do Tesouro Nacional",
    kind: "API",
    baseUrl: "https://siconfi.tesouro.gov.br/",
  },
  {
    slug: "tse-dados-abertos",
    name: "Portal de Dados Abertos do TSE",
    publisher: "Tribunal Superior Eleitoral",
    kind: "OPEN_DATA",
    baseUrl: "https://dadosabertos.tse.jus.br/",
  },
] as const;

async function main() {
  const municipality = await prisma.municipality.upsert({
    where: { slug: "gravatai" },
    update: {},
    // Código IBGE a confirmar contra a API de localidades do IBGE na Fase 3 (ver DATA_SOURCES.md).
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
      update: { name: s.name, baseUrl: s.baseUrl },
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

  console.warn(
    `Seed concluído: município ${municipality.name}, ${ROLES.length} papéis, ${PERMISSIONS.length} permissões, ${SOURCES.length} fontes.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
