import "server-only";
import { prisma } from "@g360/database";
import { SITE } from "./site";

/**
 * Camada de leitura pública. Regras:
 *  - Somente registros PUBLISHED aparecem para o cidadão.
 *  - Registros com origin = DEMO nunca aparecem em produção.
 */
const publicOrigin =
  process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" as const } } : {};

export async function getMunicipality() {
  return prisma.municipality.findUnique({ where: { slug: SITE.municipalitySlug } });
}

export async function getHomeIndicators(keys: string[]) {
  const m = await getMunicipality();
  if (!m) return [];
  const rows = await prisma.indicator.findMany({
    where: { municipalityId: m.id, key: { in: keys }, status: "PUBLISHED", ...publicOrigin },
    orderBy: { periodEnd: "desc" },
  });
  // Mais recente por chave
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.key)) latest.set(r.key, r);
  return [...latest.values()];
}

export async function getFeed(filter: {
  type?: string;
  topic?: string;
  neighborhood?: string;
  from?: Date;
  to?: Date;
  take?: number;
}) {
  const m = await getMunicipality();
  if (!m) return [];
  return prisma.feedEvent.findMany({
    where: {
      municipalityId: m.id,
      status: "PUBLISHED",
      ...publicOrigin,
      ...(filter.type ? { type: filter.type as never } : {}),
      ...(filter.topic ? { topics: { has: filter.topic } } : {}),
      ...(filter.neighborhood ? { neighborhood: filter.neighborhood } : {}),
      ...(filter.from || filter.to
        ? {
            occurredAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { occurredAt: "desc" },
    take: filter.take ?? 20,
  });
}

export async function getSourcesStatus() {
  return prisma.publicSource.findMany({
    orderBy: [{ municipalityId: "desc" }, { name: "asc" }],
    include: {
      jobs: {
        select: {
          id: true,
          name: true,
          agent: true,
          enabled: true,
          paused: true,
          lastRunAt: true,
          nextRunAt: true,
          intervalSeconds: true,
        },
      },
    },
  });
}
