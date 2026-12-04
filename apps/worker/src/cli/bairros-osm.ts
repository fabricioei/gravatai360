/**
 * Gera um GeoJSON com os bairros de Gravataí que o OpenStreetMap tem desenhados (NÃO oficial).
 *
 *   pnpm bairros:osm /tmp/bairros-osm.geojson [--municipio-nome Gravataí]
 *   pnpm bairros:osm - > /tmp/bairros-osm.geojson      (arquivo na saída padrão; mensagens no stderr)
 *
 * No container o usuário é "app": grave em /tmp (os volumes montados como root não aceitam escrita).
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

// Mensagens vão para o stderr para a saída padrão poder levar o GeoJSON ("-").
const out = (s: string) => process.stderr.write(s + "\n");
const file = process.argv[2];
const i = process.argv.indexOf("--municipio-nome");
const city = i > 0 ? process.argv[i + 1]! : "Gravataí";
if (!file || (file.startsWith("-") && file !== "-")) {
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
  const { areas, pointsOnly, excluded } = parseOverpass(await res.json(), city);
  out(`Com contorno no OSM: ${areas.length}. Só como ponto (sem limite): ${pointsOnly.length}.`);
  if (excluded.length)
    out(`  fora por não serem bairros (município, distrito, condomínio): ${excluded.join(", ")}`);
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
  const body = JSON.stringify(collection);
  if (file === "-") process.stdout.write(body + "\n");
  else
    await writeFile(file, body).catch((e: NodeJS.ErrnoException) => {
      throw new Error(
        e.code === "EACCES"
          ? `Sem permissão para gravar em ${file}. Use /tmp/bairros-osm.geojson ou "-" (saída padrão).`
          : e.message,
      );
    });
  out(`GeoJSON com ${collection.features.length} bairros: ${file === "-" ? "saída padrão" : file}`);
  out(
    `Próximo passo: pnpm bairros:importar ${file === "-" ? "<arquivo>" : file} --fonte https://www.openstreetmap.org/copyright --campo-nome nome --simular`,
  );
} catch (e) {
  process.stderr.write(`${(e as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
