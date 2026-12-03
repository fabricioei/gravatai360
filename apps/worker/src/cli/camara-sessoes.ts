/**
 * Converte sessões lidas no site da Câmara de Gravataí em arquivo de importação
 * g360.legislativo/v1 (presença, matérias com autor e resultado, voto de cada vereador). O
 * resultado é enviado em /admin/importacao, onde passa por simulação e revisão humana.
 *
 *   pnpm -s camara:sessoes <sessoes-lidas.json> [--lido-em AAAA-MM-DD] > camara-sessoes.json
 *
 * A entrada é uma lista de sessões no formato `CamaraRawSession` (packages/collectors/src/camara.ts),
 * lida com uma pessoa no navegador: o site da Câmara tem verificação anti-robô e não é coletado
 * automaticamente. Não acessa a rede nem o banco. Avisos saem na saída de erro.
 */
import { readFileSync } from "node:fs";
import { camaraSessionsToImport, type CamaraRawSession } from "@g360/collectors";

const file = process.argv[2];
const i = process.argv.indexOf("--lido-em");
const retrievedAt = i > 0 ? process.argv[i + 1] : new Date().toISOString().slice(0, 10);
if (!file || file.startsWith("--") || !retrievedAt || !/^\d{4}-\d{2}-\d{2}$/.test(retrievedAt)) {
  process.stderr.write("Uso: pnpm -s camara:sessoes <sessoes-lidas.json> [--lido-em AAAA-MM-DD]\n");
  process.exit(2);
}
const raw = JSON.parse(readFileSync(file, "utf8")) as CamaraRawSession[];
if (!Array.isArray(raw)) {
  process.stderr.write("O arquivo precisa ser uma lista de sessões.\n");
  process.exit(2);
}
const { data, warnings } = camaraSessionsToImport(raw, retrievedAt);
for (const w of warnings) process.stderr.write(`Aviso: ${w}\n`);
process.stderr.write(
  `Sessões ${data.sessions?.length ?? 0}, matérias ${data.projects?.length ?? 0}, votos ${data.votes?.length ?? 0}, avisos ${warnings.length}.\n`,
);
process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
