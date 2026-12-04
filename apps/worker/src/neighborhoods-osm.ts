/**
 * Bairros a partir do OpenStreetMap (alternativa NÃO oficial, enquanto não há arquivo da Prefeitura).
 * Busca no Overpass as relações de bairro dentro do limite de Gravataí, monta os polígonos no PostGIS
 * e grava um GeoJSON para revisão. A gravação no banco continua sendo feita pelo `bairros:importar`.
 */
import type { PrismaClient } from "@g360/database";

export const OSM_SOURCE_URL = "https://www.openstreetmap.org/copyright";
export const OSM_LABEL = "OpenStreetMap (não oficial)";

/**
 * Consulta: áreas marcadas como bairro (place=suburb/neighbourhood/quarter ou admin_level=10) com
 * geometria. Distritos (admin_level 9) e o próprio município ficam de fora.
 */
export function overpassQuery(municipality = "Gravataí") {
  const name = municipality.replace(/"/g, "");
  return `[out:json][timeout:90];
area["boundary"="administrative"]["admin_level"="8"]["name"="${name}"]->.a;
(
  relation(area.a)["boundary"="administrative"]["admin_level"="10"];
  relation(area.a)["place"~"^(suburb|neighbourhood|quarter)$"];
  way(area.a)["place"~"^(suburb|neighbourhood|quarter)$"];
);
out geom;
node(area.a)["place"~"^(suburb|neighbourhood|quarter)$"];
out tags;`;
}

interface OsmPoint {
  lat: number;
  lon: number;
}
interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  geometry?: OsmPoint[];
  members?: { type: string; role: string; geometry?: OsmPoint[] }[];
}

/** Condomínios, loteamentos fechados e afins marcados como "bairro" no OSM não são bairros. */
function notNeighborhood(tags: Record<string, string>, municipality: string) {
  const name = (tags.name ?? "").trim().toLowerCase();
  return (
    name === municipality.toLowerCase() ||
    (tags.boundary === "administrative" && tags.admin_level !== "10") ||
    Boolean(tags.landuse || tags.building || tags.amenity || tags.residential) ||
    tags.access === "private" ||
    /^(condom[ií]nio|residencial|loteamento)\b/.test(name)
  );
}

export interface OsmArea {
  name: string;
  osmId: string;
  /** Linhas (contornos externos e internos) em [lng, lat]; o PostGIS monta o polígono. */
  lines: [number, number][][];
}

/** Separa o que tem contorno (vira polígono) do que é só um ponto com nome (não serve para limites). */
export function parseOverpass(json: unknown, municipality = "Gravataí") {
  const elements = ((json as { elements?: OsmElement[] })?.elements ?? []) as OsmElement[];
  const areas: OsmArea[] = [];
  const pointsOnly: string[] = [];
  const excluded: string[] = [];
  const toLine = (g?: OsmPoint[]) =>
    (g ?? []).map((p) => [p.lon, p.lat] as [number, number]).filter((p) => p.length === 2);
  for (const e of elements) {
    const name = e.tags?.name?.trim();
    if (!name) continue;
    if (notNeighborhood(e.tags ?? {}, municipality)) {
      excluded.push(name);
      continue;
    }
    if (e.type === "node") {
      pointsOnly.push(name);
      continue;
    }
    const lines =
      e.type === "way"
        ? [toLine(e.geometry)]
        : (e.members ?? [])
            .filter(
              (m) =>
                m.type === "way" && (m.role === "outer" || m.role === "inner" || m.role === ""),
            )
            .map((m) => toLine(m.geometry));
    const valid = lines.filter((l) => l.length >= 2);
    if (valid.length) areas.push({ name, osmId: `${e.type}/${e.id}`, lines: valid });
  }
  return { areas, pointsOnly, excluded };
}

/** Monta cada área com ST_BuildArea; descarta o que não fecha um polígono. */
export async function buildFeatureCollection(prisma: PrismaClient, areas: OsmArea[]) {
  const features: unknown[] = [];
  const failed: string[] = [];
  for (const a of areas) {
    const lines = JSON.stringify({ type: "MultiLineString", coordinates: a.lines });
    const [row] = await prisma.$queryRaw<{ geo: string | null }[]>`
      SELECT ST_AsGeoJSON(ST_Multi(ST_CollectionExtract(ST_MakeValid(
        ST_BuildArea(ST_Node(ST_SetSRID(ST_GeomFromGeoJSON(${lines}), 4326)))), 3)), 6) AS geo`;
    const geometry = row?.geo ? (JSON.parse(row.geo) as { coordinates: unknown[] }) : null;
    if (!geometry || geometry.coordinates.length === 0) {
      failed.push(a.name);
      continue;
    }
    features.push({
      type: "Feature",
      properties: { nome: a.name, osm_id: a.osmId, fonte: OSM_LABEL },
      geometry,
    });
  }
  return { collection: { type: "FeatureCollection", features }, failed };
}
