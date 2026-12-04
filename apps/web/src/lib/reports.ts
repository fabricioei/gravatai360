import "server-only";
import type * as GeoJSON from "geojson";
import { prisma, type Prisma } from "@g360/database";
import {
  DUPLICATE_RADIUS_M,
  DUPLICATE_WINDOW_DAYS,
  PUBLIC_REPORT_STATUSES,
  REPORT_PERIODS,
  REPORT_STATUS_FILTER,
  formatProtocol,
  isProtocol,
  type ReportPeriodKey,
  type ReportStatusFilterKey,
  type ReportStatusKey,
} from "@g360/shared";
import { getMunicipality } from "./data";
import { PAGE_SIZE, publicName } from "./participation";

type PublicStatus = (typeof PUBLIC_REPORT_STATUSES)[number];
const PUBLIC = [...PUBLIC_REPORT_STATUSES] as PublicStatus[];

/** Endereço público de uma ocorrência (protocolo quando houver; id nos registros em criação). */
export function reportUrl(r: { id: string; protocol: string | null }) {
  return `/meu-bairro/ocorrencias/${r.protocol ?? r.id}`;
}

/** Nome exibido do autor: só o primeiro nome, ou "Morador anônimo" quando pediu anonimato público. */
export function reportAuthor(r: { anonymous: boolean; user: { name: string } }) {
  return r.anonymous ? "Morador anônimo" : publicName(r.user.name);
}

export async function listCategories(opts: { activeOnly?: boolean } = {}) {
  return prisma.reportCategoryConfig.findMany({
    where: opts.activeOnly ? { active: true } : {},
    include: { agency: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}
export type ReportCategoryRow = Awaited<ReturnType<typeof listCategories>>[number];

export async function listNeighborhoods() {
  const m = await getMunicipality();
  if (!m) return [];
  return prisma.neighborhood.findMany({
    where: { municipalityId: m.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true },
  });
}

export interface ReportFilters {
  period?: ReportPeriodKey;
  neighborhoodSlug?: string;
  categorySlug?: string;
  status?: ReportStatusFilterKey;
}

/** Bairro oficial pelo endereço, com o contorno em GeoJSON quando houver polígono. */
export async function getNeighborhood(slug: string) {
  const m = await getMunicipality();
  if (!m || !/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const n = await prisma.neighborhood.findUnique({
    where: { municipalityId_slug: { municipalityId: m.id, slug } },
    select: { id: true, name: true, slug: true, sourceUrl: true },
  });
  if (!n) return null;
  const [g] = await prisma.$queryRaw<{ geo: string | null }[]>`
    SELECT ST_AsGeoJSON(boundary, 6) AS geo FROM neighborhoods WHERE id = ${n.id}`;
  return { ...n, boundary: g?.geo ? (JSON.parse(g.geo) as GeoJSON.MultiPolygon) : null };
}

/** Lê os filtros do endereço, aceitando só valores conhecidos. */
export function parseReportFilters(sp: Record<string, string | undefined>): ReportFilters {
  const slug = (v?: string) => (v && /^[a-z0-9-]{2,80}$/.test(v) ? v : undefined);
  return {
    period:
      sp.periodo && sp.periodo in REPORT_PERIODS ? (sp.periodo as ReportPeriodKey) : undefined,
    neighborhoodSlug: slug(sp.bairro),
    categorySlug: slug(sp.categoria),
    status:
      sp.situacao && sp.situacao in REPORT_STATUS_FILTER
        ? (sp.situacao as ReportStatusFilterKey)
        : undefined,
  };
}

/** Filtro público (mesmo da lista) para outras consultas, como o mapa. */
export function reportWhere(f: ReportFilters) {
  return baseWhere(f, true);
}

async function baseWhere(f: ReportFilters, withStatus: boolean) {
  const m = await getMunicipality();
  if (!m) return null;
  const statuses: ReportStatusKey[] =
    withStatus && f.status ? [...REPORT_STATUS_FILTER[f.status].statuses] : PUBLIC;
  const where: Prisma.CitizenReportWhereInput = {
    municipalityId: m.id,
    status: { in: statuses },
    ...(f.period
      ? { createdAt: { gte: new Date(Date.now() - REPORT_PERIODS[f.period].days * 86_400_000) } }
      : {}),
    ...(f.categorySlug ? { categoryRef: { slug: f.categorySlug } } : {}),
    ...(f.neighborhoodSlug ? { neighborhood: { slug: f.neighborhoodSlug } } : {}),
  };
  return where;
}

const listSelect = {
  id: true,
  protocol: true,
  title: true,
  category: true,
  description: true,
  locationHint: true,
  photoKey: true,
  status: true,
  anonymous: true,
  createdAt: true,
  user: { select: { name: true } },
  categoryRef: { select: { slug: true, name: true, icon: true, color: true } },
  neighborhood: { select: { name: true, slug: true } },
  media: {
    where: { hidden: false, kind: "PHOTO", phase: "REPORT" },
    orderBy: { sortOrder: "asc" as const },
    take: 1,
    select: { key: true },
  },
  _count: { select: { supports: true } },
} satisfies Prisma.CitizenReportSelect;

export async function listReports(
  f: ReportFilters & {
    order: "recentes" | "apoios" | "solucao";
    page: number;
    pageSize?: number;
    /** Só ocorrências com pelo menos um apoio. */
    supported?: boolean;
  },
) {
  const base = await baseWhere(f, true);
  if (!base) return { rows: [], total: 0, pages: 1 };
  const where: Prisma.CitizenReportWhereInput = f.supported
    ? { ...base, supports: { some: {} } }
    : base;
  const size = f.pageSize ?? PAGE_SIZE;
  const [rows, total] = await Promise.all([
    prisma.citizenReport.findMany({
      where,
      orderBy:
        f.order === "apoios"
          ? [{ supports: { _count: "desc" } }, { createdAt: "desc" }]
          : f.order === "solucao"
            ? [{ resolvedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }]
            : [{ createdAt: "desc" }],
      skip: (f.page - 1) * size,
      take: size,
      select: listSelect,
    }),
    prisma.citizenReport.count({ where }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / size)) };
}
export type ReportListRow = Awaited<ReturnType<typeof listReports>>["rows"][number];

export interface ReportStats {
  total: number;
  awaiting: number;
  forwarded: number;
  inProgress: number;
  resolved: number;
  /** Média em horas entre a validação e a primeira resposta (órgão ou vereador). */
  avgResponseHours: number | null;
  responded: number;
  /** Resolvidas (solução confirmada) ÷ total. */
  resolutionRate: number | null;
}

/**
 * Indicadores do painel público, calculados direto do banco a cada visita. Só ocorrências validadas
 * e publicadas entram na conta. Metodologia em /meu-bairro/metodologia.
 */
export async function reportStats(f: ReportFilters): Promise<ReportStats> {
  const where = await baseWhere({ ...f, status: undefined }, false);
  const empty: ReportStats = {
    total: 0,
    awaiting: 0,
    forwarded: 0,
    inProgress: 0,
    resolved: 0,
    avgResponseHours: null,
    responded: 0,
    resolutionRate: null,
  };
  if (!where) return empty;
  const [byStatus, everForwarded, response] = await Promise.all([
    prisma.citizenReport.groupBy({ by: ["status"], where, _count: { _all: true } }),
    prisma.citizenReport.count({ where: { ...where, forwardedAt: { not: null } } }),
    prisma.citizenReport.findMany({
      where: { ...where, firstResponseAt: { not: null } },
      select: { firstResponseAt: true, validatedAt: true, createdAt: true },
    }),
  ]);
  const count = (s: readonly string[]) =>
    byStatus.filter((r) => s.includes(r.status)).reduce((a, r) => a + r._count._all, 0);
  const total = count(PUBLIC);
  const resolved = count(REPORT_STATUS_FILTER.resolvidas.statuses);
  const hours = response.map(
    (r) => (r.firstResponseAt!.getTime() - (r.validatedAt ?? r.createdAt).getTime()) / 3_600_000,
  );
  // Ocorrências abertas sem nenhuma resposta registrada (o envio sozinho não conta como resposta).
  const awaiting = await prisma.citizenReport.count({
    where: {
      ...where,
      status: { in: [...REPORT_STATUS_FILTER.aguardando.statuses] },
      firstResponseAt: null,
    },
  });
  return {
    total,
    awaiting,
    forwarded: everForwarded,
    inProgress: count(REPORT_STATUS_FILTER.andamento.statuses),
    resolved,
    avgResponseHours: hours.length
      ? Math.max(0, hours.reduce((a, b) => a + b, 0) / hours.length)
      : null,
    responded: hours.length,
    resolutionRate: total ? resolved / total : null,
  };
}

export async function reportCoords(id: string) {
  const rows = await prisma.$queryRaw<{ lat: number; lng: number }[]>`
    SELECT ST_Y(location) AS lat, ST_X(location) AS lng FROM citizen_reports
    WHERE id = ${id} AND location IS NOT NULL`;
  return rows[0] ?? null;
}

/**
 * Ocorrência pública, ou do próprio autor / moderação enquanto pendente. Aceita o protocolo
 * (G360-AAAA-NNNNNN) ou o identificador interno.
 */
export async function getReport(
  idOrProtocol: string,
  viewer?: { userId: string; canModerate: boolean },
) {
  const r = await prisma.citizenReport.findUnique({
    where: isProtocol(idOrProtocol) ? { protocol: idOrProtocol } : { id: idOrProtocol },
    include: {
      user: { select: { name: true } },
      categoryRef: { include: { agency: true } },
      neighborhood: { select: { name: true, slug: true } },
      media: { orderBy: [{ phase: "asc" }, { sortOrder: "asc" }] },
      _count: { select: { supports: true } },
    },
  });
  if (!r) return null;
  const isOwner = viewer?.userId === r.userId;
  const canModerate = Boolean(viewer?.canModerate);
  const isPublic = (PUBLIC as string[]).includes(r.status);
  if (!isPublic && !isOwner && !canModerate) return null;
  const [coords, supported, comments, duplicateOf, events] = await Promise.all([
    reportCoords(r.id),
    viewer
      ? prisma.reportSupport
          .findUnique({ where: { reportId_userId: { reportId: r.id, userId: viewer.userId } } })
          .then(Boolean)
      : false,
    prisma.comment.findMany({
      where: {
        targetType: "report",
        targetId: r.id,
        deletedAt: null,
        OR: [
          { moderation: "APPROVED" },
          ...(viewer ? [{ userId: viewer.userId, moderation: "PENDING" as const }] : []),
        ],
      },
      orderBy: { createdAt: "asc" },
      take: 200,
      include: { user: { select: { name: true } } },
    }),
    r.duplicateOfId
      ? prisma.citizenReport.findFirst({
          where: { id: r.duplicateOfId, status: { in: PUBLIC } },
          select: { id: true, protocol: true },
        })
      : null,
    prisma.reportEvent.findMany({
      where: { reportId: r.id, ...(canModerate ? {} : { isPublic: true }) },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  // Fotos ocultadas pela moderação só aparecem para a moderação.
  const media = r.media.filter((m) => canModerate || !m.hidden);
  return {
    ...r,
    media,
    coords,
    supported,
    comments,
    isOwner,
    isPublic,
    canModerate,
    duplicateOf,
    events,
  };
}
export type ReportDetail = NonNullable<Awaited<ReturnType<typeof getReport>>>;

/**
 * Ocorrências públicas e abertas da mesma categoria a até 150 m, dos últimos 90 dias.
 * Usado para sugerir "apoie a ocorrência que já existe" em vez de abrir outra.
 */
export async function findNearbyReports(
  categoryId: string,
  lat: number,
  lng: number,
  excludeId?: string,
) {
  return prisma.$queryRaw<
    {
      id: string;
      protocol: string | null;
      title: string | null;
      description: string;
      locationHint: string | null;
      distance: number;
      supports: number;
    }[]
  >`
    SELECT r.id, r.protocol, r.title, r.description, r."locationHint",
           round(ST_Distance(r.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography))::int AS distance,
           (SELECT count(*)::int FROM report_supports s WHERE s."reportId" = r.id) AS supports
    FROM citizen_reports r
    WHERE r."categoryId" = ${categoryId}
      AND r.status IN ('REGISTERED', 'FORWARDED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'SOLUTION_REPORTED', 'REOPENED')
      AND r.location IS NOT NULL
      AND r."createdAt" >= now() - make_interval(days => ${DUPLICATE_WINDOW_DAYS})
      AND ST_DWithin(r.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${DUPLICATE_RADIUS_M})
      AND r.id <> ${excludeId ?? ""}
    ORDER BY distance ASC
    LIMIT 5`;
}

/** Próximo protocolo do ano (fuso de Brasília), atômico mesmo com envios simultâneos. */
export async function nextProtocol(tx: Prisma.TransactionClient, now = new Date()) {
  const year = Number(
    new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(now),
  );
  const rows = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO report_protocol_counters (year, last) VALUES (${year}, 1)
    ON CONFLICT (year) DO UPDATE SET last = report_protocol_counters.last + 1
    RETURNING last`;
  return formatProtocol(year, rows[0]!.last);
}

/** Ocorrências públicas para o sitemap (endereço pelo protocolo). */
export async function listReportsForSitemap() {
  const rows = await prisma.citizenReport.findMany({
    where: { status: { in: PUBLIC }, protocol: { not: null } },
    orderBy: { updatedAt: "desc" },
    take: 5000,
    select: { protocol: true, updatedAt: true },
  });
  return rows as { protocol: string; updatedAt: Date }[];
}
