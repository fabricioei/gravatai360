/**
 * Executa uma coleta uma vez, fora do agendamento, para validar a fonte no VPS.
 *
 *   pnpm coletar <coletor>             # simulação: consulta a fonte e mostra o resumo, sem gravar
 *   pnpm coletar <coletor> --gravar    # grava documentos e tabelas (mesmo caminho do agendamento)
 *
 * Coletores: pncp.*, siconfi.*, tcers.licitacon.*, cespro.legislacao, ibge.agregados, atende.*. A tarefa precisa existir em
 * collection_jobs (criada pelo seed). Roda mesmo com a tarefa desligada: ligar o agendamento
 * continua sendo decisão no painel.
 */
import "dotenv/config";
import { prisma } from "@g360/database";
import { COLLECTORS } from "@g360/collectors";
import { runCollection } from "../processors/collect";

const args = process.argv.slice(2);
const key = args.find((a) => !a.startsWith("--"));
const write = args.includes("--gravar");

if (!key || !COLLECTORS.some((c) => c.key === key)) {
  console.error(`Uso: pnpm coletar <${COLLECTORS.map((c) => c.key).join(" | ")}> [--gravar]`);
  process.exit(2);
}

const job = await prisma.collectionJob.findFirst({ where: { name: key } });
if (!job) {
  console.error(`Tarefa "${key}" não existe. Rode o seed (pnpm db:seed) antes.`);
  process.exit(2);
}

console.error(write ? `Coletando e gravando: ${key}…` : `Simulação (nada é gravado): ${key}…`);
try {
  const summary = await runCollection(job.id, { dryRun: !write, ignoreDisabled: true });
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} catch (e) {
  const cause = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : "";
  console.error(`Falhou: ${e instanceof Error ? e.message : String(e)}${cause}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
