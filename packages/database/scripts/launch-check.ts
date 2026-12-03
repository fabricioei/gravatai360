/**
 * Confere se o ambiente está pronto para o lançamento público. Só lê o banco e a configuração.
 * No VPS: docker compose -f docker-compose.prod.yml run --rm migrate pnpm verificar-lancamento
 * Sai com código 1 se algum item que bloqueia o lançamento falhar.
 */
import "dotenv/config";
import { createPrismaClient } from "../src/client";
import {
  databaseLaunchChecks,
  environmentLaunchChecks,
  summarizeLaunchChecks,
} from "../src/launch-check";

const prisma = createPrismaClient();
try {
  const checks = [...environmentLaunchChecks(), ...(await databaseLaunchChecks(prisma))];
  for (const c of checks) {
    const mark = c.ok ? "OK  " : c.level === "bloqueia" ? "FALTA" : "AVISO";
    console.warn(`[${mark}] ${c.label}\n        ${c.detail}`);
  }
  const { ready, blocking, warnings } = summarizeLaunchChecks(checks);
  console.warn(
    ready
      ? `\nPronto para lançar pelo que dá para conferir daqui (${warnings.length} aviso(s)).`
      : `\nAinda não: ${blocking.length} item(ns) bloqueiam o lançamento.`,
  );
  console.warn(
    "Confira também fora do servidor: DNS, certificado HTTPS, monitor de /api/health, backup fora do VPS " +
      "(/admin/backup) e revisão jurídica (docs/production-checklist.md).",
  );
  process.exitCode = ready ? 0 : 1;
} finally {
  await prisma.$disconnect();
}
