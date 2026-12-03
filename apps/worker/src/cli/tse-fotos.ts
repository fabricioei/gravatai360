/**
 * Aplica as fotos oficiais de candidatura do TSE aos representantes já importados.
 *
 *   pnpm tse:fotos <pasta com as fotos extraídas> --fonte <url da página do conjunto no TSE> \
 *     [--ano 2024] [--municipio gravatai] [--simular]
 *
 * A pasta é o conteúdo extraído do arquivo de fotos de candidatos do estado, baixado do Portal de
 * Dados Abertos do TSE. Cada foto é ligada ao representante pelo número sequencial do candidato
 * (SQ_CANDIDATO) que aparece no nome do arquivo. Rode depois de importar os eleitos
 * (`pnpm tse:candidatos` + /admin/importacao). Perfil já publicado volta para revisão.
 * Não acessa a rede: lê a pasta, grava no armazenamento de fotos e no banco.
 */
import "dotenv/config";
import { prisma } from "@g360/database";
import { photoStore } from "../photo-store";
import { applyTsePhotos } from "../tse-photos";

function arg(name: string, fallback?: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}
const dir = process.argv[2];
const source = arg("fonte");
const year = Number(arg("ano", "2024"));
const dryRun = process.argv.includes("--simular");
if (
  !dir ||
  dir.startsWith("--") ||
  !source ||
  !/^https:\/\//.test(source) ||
  !Number.isInteger(year)
) {
  process.stderr.write(
    "Uso: pnpm tse:fotos <pasta das fotos> --fonte https://... [--ano 2024] [--municipio gravatai] [--simular]\n",
  );
  process.exit(2);
}

try {
  const r = await applyTsePhotos(prisma, photoStore(), {
    dir,
    sourceUrl: source,
    year,
    municipalitySlug: arg("municipio", "gravatai")!,
    dryRun,
  });
  const out = (s: string) => process.stdout.write(s + "\n");
  out(dryRun ? "SIMULAÇÃO: nada foi gravado." : "Fotos aplicadas.");
  for (const a of r.applied)
    out(`  foto: ${a.ballotName} <- ${a.file}${a.backToReview ? " (voltou para revisão)" : ""}`);
  for (const n of r.unchanged) out(`  sem mudança: ${n}`);
  for (const n of r.missing) out(`  sem foto na pasta: ${n}`);
  for (const f of r.failed) out(`  falhou: ${f.ballotName} <- ${f.file} (${f.reason})`);
  out(
    `Total: ${r.applied.length} com foto, ${r.unchanged.length} sem mudança, ${r.missing.length} sem arquivo, ${r.failed.length} com falha.`,
  );
  if (r.applied.length === 0 && r.unchanged.length === 0)
    out(
      "Nenhuma foto ligada. Confira se os eleitos já foram importados e se a pasta é a das fotos extraídas.",
    );
  process.exitCode = r.failed.length ? 1 : 0;
} finally {
  await prisma.$disconnect();
}
