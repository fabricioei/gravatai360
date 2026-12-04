import "server-only";
import { prisma, type Prisma } from "@g360/database";
import { REPORT_STATUS, type ReportStatusKey } from "@g360/shared";

export interface AdminReportFilters {
  status?: ReportStatusKey;
  category?: string;
  neighborhood?: string;
  q?: string;
}

/** Filtros do painel lidos do endereço (só valores conhecidos). */
export function parseAdminReportFilters(
  sp: Record<string, string | undefined>,
): AdminReportFilters {
  const slug = (v?: string) => (v && /^[a-z0-9-]{1,80}$/.test(v) ? v : undefined);
  const q = sp.q?.trim().slice(0, 80);
  return {
    status:
      sp.situacao && sp.situacao in REPORT_STATUS ? (sp.situacao as ReportStatusKey) : undefined,
    category: slug(sp.categoria),
    neighborhood: slug(sp.bairro),
    q: q || undefined,
  };
}

export function adminReportWhere(f: AdminReportFilters): Prisma.CitizenReportWhereInput {
  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.category ? { categoryRef: { slug: f.category } } : {}),
    ...(f.neighborhood ? { neighborhood: { slug: f.neighborhood } } : {}),
    ...(f.q
      ? {
          OR: [
            { protocol: { equals: f.q.toUpperCase() } },
            { title: { contains: f.q, mode: "insensitive" as const } },
            { locationHint: { contains: f.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}

export function adminReportQuery(f: AdminReportFilters) {
  const u = new URLSearchParams();
  if (f.status) u.set("situacao", f.status);
  if (f.category) u.set("categoria", f.category);
  if (f.neighborhood) u.set("bairro", f.neighborhood);
  if (f.q) u.set("q", f.q);
  return u.toString();
}

/** Linha do CSV: campo entre aspas, sem permitir fórmula de planilha (CSV injection). */
export function csvCell(v: unknown) {
  let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function listAdminReports(
  f: AdminReportFilters,
  opts: { skip?: number; take: number },
) {
  return prisma.citizenReport.findMany({
    where: adminReportWhere(f),
    orderBy: { createdAt: "desc" },
    skip: opts.skip ?? 0,
    take: opts.take,
    select: {
      id: true,
      protocol: true,
      title: true,
      status: true,
      createdAt: true,
      anonymous: true,
      forwardedTo: true,
      forwardedAt: true,
      firstResponseAt: true,
      resolvedAt: true,
      reopenCount: true,
      categoryRef: { select: { name: true, slug: true } },
      neighborhood: { select: { name: true } },
      _count: { select: { supports: true, media: true } },
    },
  });
}
