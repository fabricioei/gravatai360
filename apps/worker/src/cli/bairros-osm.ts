/**
 * Gera um GeoJSON com os bairros de Gravataí que o OpenStreetMap tem desenhados (NÃO oficial).
 *
 *   pnpm bairros:osm /caminho/bairros-osm.geojson [--municipio-nome Gravataí]
 *
 * Só grava o arquivo se houver polígonos. Depois, revise e carregue com:
 *   pnpm bairros:importar /caminho/bairros-osm.geojson --fonte https://www.openstreetmap.org/copyright --campo-nome nome --simular
 * As páginas mostram esses limites como "OpenStreetMap (não oficial)", com o crédito exigido pela ODbL.
 */
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { prisma } from "@g360/database";
import { USER_AGENT } from "@g360/collectors";
import { buildFeatureCollection, overpassQuery, parseOverpass } from "../neighborhoods-osm";

const out = (s: string) => process.stdout.write(s + "\n");
const file = process.argv[2];
const i = process.argv.indexOf("--municipio-nome");
const city = i > 0 ? process.argv[i + 1]! : "Gravataí";
if (!file || file.startsWith("--")) {
  process.stderr.write("Uso: pnpm bairros:osm <saida.geojson> [--municipio-nome Gravataí]\n");
  process.exit(2);
}
try {
  const endpoint = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data: overpassQuery(city) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Overpass respondeu ${res.status}. Tente mais tarde.`);
  const { areas, pointsOnly } = parseOverpass(await res.json());
  out(`Com contorno no OSM: ${areas.length}. Só como ponto (sem limite): ${pointsOnly.length}.`);
  if (pointsOnly.length) out(`  só ponto: ${pointsOnly.join(", ")}`);
  if (areas.length === 0) {
    out("O OpenStreetMap não tem polígonos de bairro de Gravataí. Nada foi gravado.");
    process.exit(1);
  }
  const { collection, failed } = await buildFeatureCollection(prisma, areas);
  if (failed.length) out(`  contorno aberto ou inválido (ficaram de fora): ${failed.join(", ")}`);
  if (collection.features.length === 0) {
    out("Nenhum contorno fechou um polígono válido. Nada foi gravado.");
    process.exit(1);
  }
  await writeFile(file, JSON.stringify(collection));
  out(`Arquivo gravado com ${collection.features.length} bairros: ${file}`);
  out(
    `Próximo passo: pnpm bairros:importar ${file} --fonte https://www.openstreetmap.org/copyright --campo-nome nome --simular`,
  );
} catch (e) {
  process.stderr.write(`${(e as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
