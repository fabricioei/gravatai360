/**
 * Importação dos bairros oficiais a partir de um arquivo GeoJSON (por exemplo, a malha de bairros do
 * Censo 2022 do IBGE convertida de shapefile, ou um arquivo publicado pela Prefeitura com base na lei
 * municipal de bairros). Não destrutivo: cria e atualiza bairros; nunca apaga.
 */
import type { PrismaClient } from "@g360/database";
import { CITY_BOX, slugify } from "@g360/shared";

const NAME_FIELDS = ["NM_BAIRRO", "nm_bairro", "NOME", "nome", "BAIRRO", "bairro", "name", "Nome"];
const MUN_FIELDS = ["CD_MUN", "cd_mun", "CD_MUNICIPIO", "cod_ibge", "CD_GEOCODM", "geocodigo"];

export interface NeighborhoodFeature {
  name: string;
  slug: string;
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown } | null;
}

export interface ParseOptions {
  ibgeCode: string;
  nameField?: string;
  municipalityField?: string;
}

export class NeighborhoodFileError extends Error {}

/** Nome em grafia de título, sem gritar ("MORADA DO VALE I" → "Morada do Vale I"). */
export function tidyName(raw: string) {
  const s = raw.trim().replace(/\s+/g, " ");
  if (s !== s.toUpperCase()) return s;
  const small = new Set(["da", "das", "de", "do", "dos", "e"]);
  return s
    .toLowerCase()
    .split(" ")
    .map((w, i) =>
      /^[ivx]+$/.test(w)
        ? w.toUpperCase()
        : i > 0 && small.has(w)
          ? w
          : w[0]!.toUpperCase() + w.slice(1),
    )
    .join(" ");
}

function inBox(coords: unknown): boolean {
  // Confere alguns vértices: o arquivo precisa estar em latitude/longitude (graus) e em Gravataí.
  const flat: number[][] = [];
  const walk = (c: unknown) => {
    if (flat.length > 50) return;
    if (Array.isArray(c) && typeof c[0] === "number") flat.push(c as number[]);
    else if (Array.isArray(c)) c.forEach(walk);
  };
  walk(coords);
  return (
    flat.length > 0 &&
    flat.every(
      ([lng, lat]) =>
        lat! >= CITY_BOX.minLat - 0.1 &&
        lat! <= CITY_BOX.maxLat + 0.1 &&
        lng! >= CITY_BOX.minLng - 0.1 &&
        lng! <= CITY_BOX.maxLng + 0.1,
    )
  );
}

/** Lê o GeoJSON e devolve só os bairros do município, com nome e polígono conferidos. */
export function parseNeighborhoods(json: unknown, opts: ParseOptions) {
  const fc = json as { type?: string; features?: unknown[] };
  if (fc?.type !== "FeatureCollection" || !Array.isArray(fc.features))
    throw new NeighborhoodFileError("O arquivo não é um GeoJSON FeatureCollection.");
  const features = fc.features as {
    properties?: Record<string, unknown>;
    geometry?: { type?: string; coordinates?: unknown } | null;
  }[];
  const props = features[0]?.properties ?? {};
  const nameField = opts.nameField ?? NAME_FIELDS.find((f) => f in props);
  if (!nameField || !(nameField in props))
    throw new NeighborhoodFileError(
      `Campo do nome do bairro não encontrado. Campos do arquivo: ${Object.keys(props).join(", ")}. Use --campo-nome.`,
    );
  const munField = opts.municipalityField ?? MUN_FIELDS.find((f) => f in props);
  const out: NeighborhoodFeature[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    const p = f.properties ?? {};
    if (munField && String(p[munField] ?? "") !== opts.ibgeCode) continue;
    const raw = String(p[nameField] ?? "").trim();
    if (!raw) continue;
    const name = tidyName(raw);
    const slug = slugify(name);
    if (!slug || seen.has(slug)) {
      skipped.push(`${name} (repetido)`);
      continue;
    }
    const g = f.geometry;
    let geometry: NeighborhoodFeature["geometry"] = null;
    if (g && (g.type === "Polygon" || g.type === "MultiPolygon")) {
      if (!inBox(g.coordinates)) {
        throw new NeighborhoodFileError(
          `O polígono de "${name}" não está em latitude/longitude dentro de Gravataí. Converta o arquivo para EPSG:4326 (veja docs/MEU-BAIRRO.md).`,
        );
      }
      geometry = { type: g.type, coordinates: g.coordinates };
    }
    seen.add(slug);
    out.push({ name, slug, geometry });
  }
  return { features: out, skipped, nameField, municipalityField: munField ?? null };
}

/** Grava os bairros (cria ou atualiza pelo slug) e liga as ocorrências sem bairro ao polígono. */
export async function importNeighborhoods(
  prisma: PrismaClient,
  items: NeighborhoodFeature[],
  opts: { ibgeCode: string; sourceUrl: string; dryRun?: boolean },
) {
  const m = await prisma.municipality.findUnique({ where: { ibgeCode: opts.ibgeCode } });
  if (!m)
    throw new NeighborhoodFileError(`Município ${opts.ibgeCode} não cadastrado. Rode o seed.`);
  const existing = await prisma.neighborhood.findMany({
    where: { municipalityId: m.id },
    select: { slug: true },
  });
  const known = new Set(existing.map((e) => e.slug));
  const created = items.filter((i) => !known.has(i.slug)).map((i) => i.name);
  const updated = items.filter((i) => known.has(i.slug)).map((i) => i.name);
  const incoming = new Set(items.map((i) => i.slug));
  const notInFile = existing.filter((e) => !incoming.has(e.slug)).map((e) => e.slug);
  if (opts.dryRun) return { created, updated, notInFile, linkedReports: 0 };
  let linkedReports = 0;
  await prisma.$transaction(async (tx) => {
    for (const it of items) {
      const n = await tx.neighborhood.upsert({
        where: { municipalityId_slug: { municipalityId: m.id, slug: it.slug } },
        create: { municipalityId: m.id, name: it.name, slug: it.slug, sourceUrl: opts.sourceUrl },
        update: { name: it.name, sourceUrl: opts.sourceUrl },
      });
      if (it.geometry)
        await tx.$executeRaw`UPDATE neighborhoods SET boundary = ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(it.geometry)}), 4326)), 3)) WHERE id = ${n.id}`;
    }
    linkedReports = await tx.$executeRaw`
      UPDATE citizen_reports r SET "neighborhoodId" = n.id
      FROM neighborhoods n
      WHERE r."neighborhoodId" IS NULL AND r.location IS NOT NULL AND n.boundary IS NOT NULL
        AND n."municipalityId" = ${m.id} AND r."municipalityId" = ${m.id}
        AND ST_Contains(n.boundary, r.location)`;
  });
  return { created, updated, notInFile, linkedReports };
}
