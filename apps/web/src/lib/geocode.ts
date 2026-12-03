import "server-only";
import { prisma } from "@g360/database";
import { slugify } from "@g360/shared";
import { getMunicipality } from "./data";
import { SITE } from "./site";

/**
 * Sugestão de rua e bairro para um ponto do mapa.
 *
 * - Bairro: primeiro pelos polígonos oficiais (PostGIS). Sem polígono, compara o nome do bairro do
 *   OpenStreetMap com a lista oficial; nunca cria bairro novo.
 * - Rua: Nominatim (OpenStreetMap), só quando a pessoa pede (um toque no mapa ou "usar minha
 *   localização"), com o ponto já arredondado (~100 m), identificação do site, no máximo 1 consulta por
 *   segundo e cache. Desligue com GEOCODER=off. Política: operations.osmfoundation.org/policies/nominatim
 */
const NOMINATIM = "https://nominatim.openstreetmap.org/reverse";
const cache = new Map<string, { street: string | null; suburb: string | null }>();
let lastCall = 0;

async function reverse(lat: number, lng: number) {
  if (process.env.GEOCODER === "off") return null;
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const now = Date.now();
  if (now - lastCall < 1100) return null; // respeita 1 consulta/s; a pessoa pode digitar a rua
  lastCall = now;
  try {
    const u = new URL(process.env.GEOCODER_URL ?? NOMINATIM);
    u.search = new URLSearchParams({
      format: "jsonv2",
      lat: lat.toFixed(3),
      lon: lng.toFixed(3),
      zoom: "17",
      addressdetails: "1",
      "accept-language": "pt-BR",
    }).toString();
    const res = await fetch(u, {
      headers: { "User-Agent": `Gravatai360/1.0 (+${SITE.url})`, Referer: SITE.url },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { address?: Record<string, string> };
    const a = j.address ?? {};
    const value = {
      street: a.road ?? a.pedestrian ?? a.footway ?? null,
      suburb: a.suburb ?? a.neighbourhood ?? a.quarter ?? a.city_district ?? null,
    };
    if (cache.size > 5000) cache.delete(cache.keys().next().value!);
    cache.set(key, value);
    return value;
  } catch {
    return null;
  }
}

/** Bairro oficial que contém o ponto (polígono), ou null. */
export async function neighborhoodAt(lat: number, lng: number) {
  const m = await getMunicipality();
  if (!m) return null;
  const rows = await prisma.$queryRaw<{ id: string; name: string; slug: string }[]>`
    SELECT id, name, slug FROM neighborhoods
    WHERE "municipalityId" = ${m.id} AND boundary IS NOT NULL
      AND ST_Contains(boundary, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326))
    LIMIT 1`;
  return rows[0] ?? null;
}

export async function suggestPlace(lat: number, lng: number) {
  const [official, osm] = await Promise.all([neighborhoodAt(lat, lng), reverse(lat, lng)]);
  let neighborhood = official;
  if (!neighborhood && osm?.suburb) {
    const m = await getMunicipality();
    neighborhood = m
      ? await prisma.neighborhood.findFirst({
          where: { municipalityId: m.id, slug: slugify(osm.suburb) },
          select: { id: true, name: true, slug: true },
        })
      : null;
  }
  return {
    street: osm?.street ?? null,
    neighborhood,
    neighborhoodSource: official ? ("polygon" as const) : neighborhood ? ("name" as const) : null,
  };
}
