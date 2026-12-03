import { prisma, type Prisma } from "@g360/database";
import { parseReportFilters, reportWhere } from "@/lib/reports";

export const dynamic = "force-dynamic";

/**
 * Pontos públicos do mapa (GeoJSON), com os mesmos filtros da página. Só ocorrências publicadas e com
 * localização aproximada. Nada de dado pessoal: protocolo, título, categoria, situação e bairro.
 */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const where = await reportWhere(parseReportFilters(sp));
  if (!where) return Response.json({ type: "FeatureCollection", features: [] });
  const ids = await prisma.citizenReport.findMany({
    where: where as Prisma.CitizenReportWhereInput,
    orderBy: { createdAt: "desc" },
    take: 3000,
    select: {
      id: true,
      protocol: true,
      title: true,
      status: true,
      locationHint: true,
      categoryRef: { select: { name: true, color: true } },
      neighborhood: { select: { name: true } },
      media: {
        where: { hidden: false, kind: "PHOTO", phase: "REPORT" },
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { key: true },
      },
    },
  });
  if (ids.length === 0) return Response.json({ type: "FeatureCollection", features: [] });
  const pts = await prisma.$queryRaw<{ id: string; lat: number; lng: number }[]>`
    SELECT id, ST_Y(location) AS lat, ST_X(location) AS lng FROM citizen_reports
    WHERE location IS NOT NULL AND id = ANY(${ids.map((i) => i.id)})`;
  const byId = new Map(ids.map((r) => [r.id, r]));
  const features = pts.map((p) => {
    const r = byId.get(p.id)!;
    return {
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: {
        protocol: r.protocol ?? r.id,
        title: r.title ?? r.categoryRef?.name ?? "Ocorrência",
        status: r.status,
        category: r.categoryRef?.name ?? "",
        color: r.categoryRef?.color ?? "#475569",
        place: r.neighborhood?.name ?? r.locationHint ?? "",
        photo: r.media[0]?.key ?? null,
      },
    };
  });
  return Response.json(
    { type: "FeatureCollection", features },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
