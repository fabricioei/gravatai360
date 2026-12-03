/**
 * Importa os bairros oficiais (nome e polígono) de um arquivo GeoJSON.
 *
 *   pnpm bairros:importar <arquivo.geojson> --fonte <url da fonte oficial> \
 *     [--municipio 4309209] [--campo-nome NM_BAIRRO] [--campo-municipio CD_MUN] [--simular]
 *
 * Fonte recomendada: malha de bairros do Censo 2022 do IBGE (bairros instituídos por lei municipal),
 * convertida para GeoJSON em latitude/longitude, ou o arquivo oficial da Prefeitura. Não acessa a
 * rede e não apaga bairros. Depois de gravar, liga as ocorrências sem bairro ao polígono certo.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { prisma } from "@g360/database";
import { NeighborhoodFileError, importNeighborhoods, parseNeighborhoods } from "../neighborhoods";

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const file = process.argv[2];
const source = arg("fonte");
const ibgeCode = arg("municipio", "4309209")!;
const dryRun = process.argv.includes("--simular");
if (
  !file ||
  file.startsWith("--") ||
  !source ||
  !/^https:\/\//.test(source) ||
  !/^\d{7}$/.test(ibgeCode)
) {
  process.stderr.write(
    "Uso: pnpm bairros:importar <arquivo.geojson> --fonte https://... [--municipio 4309209] [--campo-nome NM_BAIRRO] [--campo-municipio CD_MUN] [--simular]\n",
  );
  process.exit(2);
}
const out = (s: string) => process.stdout.write(s + "\n");
try {
  const parsed = parseNeighborhoods(JSON.parse(await readFile(file, "utf8")), {
    ibgeCode,
    nameField: arg("campo-nome"),
    municipalityField: arg("campo-municipio"),
  });
  out(
    `Campo do nome: ${parsed.nameField}. Campo do município: ${parsed.municipalityField ?? "(nenhum: todos os itens do arquivo)"}.`,
  );
  if (parsed.features.length === 0) {
    out("Nenhum bairro do município no arquivo. Confira --municipio e --campo-municipio.");
    process.exit(1);
  }
  const r = await importNeighborhoods(prisma, parsed.features, {
    ibgeCode,
    sourceUrl: source,
    dryRun,
  });
  out(dryRun ? "SIMULAÇÃO: nada foi gravado." : "Bairros gravados.");
  out(`  novos (${r.created.length}): ${r.created.join(", ") || "—"}`);
  out(`  atualizados (${r.updated.length}): ${r.updated.join(", ") || "—"}`);
  if (parsed.skipped.length) out(`  ignorados: ${parsed.skipped.join(", ")}`);
  if (r.notInFile.length)
    out(
      `  já cadastrados e fora do arquivo (mantidos, confira no painel): ${r.notInFile.join(", ")}`,
    );
  out(`  sem polígono: ${parsed.features.filter((f) => !f.geometry).length}`);
  if (!dryRun) out(`  ocorrências ligadas a um bairro pelo mapa: ${r.linkedReports}`);
} catch (e) {
  if (e instanceof NeighborhoodFileError || e instanceof SyntaxError) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
  throw e;
} finally {
  await prisma.$disconnect();
}
