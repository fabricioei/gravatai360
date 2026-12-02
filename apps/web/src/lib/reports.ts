import "server-only";
import { prisma } from "@g360/database";
import {
  DUPLICATE_RADIUS_M,
  DUPLICATE_WINDOW_DAYS,
  PUBLIC_REPORT_STATUSES,
  type ReportCategoryKey,
} from "@g360/shared";
import { getMunicipality } from "./data";
import { PAGE_SIZE } from "./participation";

type PublicStatus = (typeof PUBLIC_REPORT_STATUSES)[number];
const PUBLIC = [...PUBLIC_REPORT_STATUSES] as PublicStatus[];

export async function listReports(f: {
  category?: ReportCategoryKey;
  order: "recentes" | "apoios";
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1 };
  const where = {
    municipalityId: m.id,
    status: { in: PUBLIC },
    ...(f.category ? { category: f.category } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.citizenReport.findMany({
      where,
      orderBy:
        f.order === "apoios"
          ? [{ supports: { _count: "desc" } }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        category: true,
        description: true,
        locationHint: true,
        photoKey: true,
        status: true,
        createdAt: true,
        user: { select: { name: true } },
        _count: { select: { supports: true } },
      },
    }),
    prisma.citizenReport.count({ where }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function reportCoords(id: string) {
  const rows = await prisma.$queryRaw<{ lat: number; lng: number }[]>`
    SELECT ST_Y(location) AS lat, ST_X(location) AS lng FROM citizen_reports
    WHERE id = ${id} AND location IS NOT NULL`;
  return rows[0] ?? null;
}

/** Registro público, ou do próprio autor / moderação enquanto pendente. */
export async function getReport(id: string, viewer?: { userId: string; canModerate: boolean }) {
  const r = await prisma.citizenReport.findUnique({
    where: { id },
    include: {
      user: { select: { name: true } },
      _count: { select: { supports: true } },
    },
  });
  if (!r) return null;
  const isOwner = viewer?.userId === r.userId;
  const isPublic = (PUBLIC as string[]).includes(r.status);
  if (!isPublic && !isOwner && !viewer?.canModerate) return null;
  const [coords, supported, comments, duplicateOf] = await Promise.all([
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
          select: { id: true },
        })
      : null,
  ]);
  return { ...r, coords, supported, comments, isOwner, isPublic, duplicateOf };
}

/**
 * Registros públicos e abertos da mesma categoria a até 150 m, dos últimos 90 dias.
 * Usado para sugerir "apoie o registro que já existe" em vez de abrir outro.
 */
export async function findNearbyReports(
  category: ReportCategoryKey,
  lat: number,
  lng: number,
  excludeId?: string,
) {
  return prisma.$queryRaw<
    {
      id: string;
      description: string;
      locationHint: string | null;
      distance: number;
      supports: number;
    }[]
  >`
    SELECT r.id, r.description, r."locationHint",
           round(ST_Distance(r.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography))::int AS distance,
           (SELECT count(*)::int FROM report_supports s WHERE s."reportId" = r.id) AS supports
    FROM citizen_reports r
    WHERE r.category = ${category}::"ReportCategory"
      AND r.status IN ('REGISTERED', 'FORWARDED', 'ACKNOWLEDGED')
      AND r.location IS NOT NULL
      AND r."createdAt" >= now() - make_interval(days => ${DUPLICATE_WINDOW_DAYS})
      AND ST_DWithin(r.location::geography, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${DUPLICATE_RADIUS_M})
      AND r.id <> ${excludeId ?? ""}
    ORDER BY distance ASC
    LIMIT 5`;
}
