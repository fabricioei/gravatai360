import type { Queue } from "bullmq";
import type { Redis } from "ioredis";
import { prisma } from "@g360/database";
import { logger } from "../logger";

export interface InfraReport {
  db: "ok" | "error";
  redis: "ok" | "error";
  queues: Record<string, { waiting: number; active: number; failed: number; delayed: number }>;
  checkedAt: string;
}

/** Agente de infraestrutura: verifica banco, Redis e filas; registra em agent_logs. */
export async function runInfraCheck(
  connection: Redis,
  queues: Map<string, Queue>,
): Promise<InfraReport> {
  const report: InfraReport = {
    db: "ok",
    redis: "ok",
    queues: {},
    checkedAt: new Date().toISOString(),
  };
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    report.db = "error";
  }
  try {
    await connection.ping();
  } catch {
    report.redis = "error";
  }
  for (const [name, q] of queues) {
    try {
      const c = await q.getJobCounts("waiting", "active", "failed", "delayed");
      report.queues[name] = {
        waiting: c.waiting ?? 0,
        active: c.active ?? 0,
        failed: c.failed ?? 0,
        delayed: c.delayed ?? 0,
      };
    } catch {
      /* Redis indisponível: já sinalizado acima */
    }
  }
  const level = report.db === "ok" && report.redis === "ok" ? "info" : "error";
  logger[level]({ report }, "Verificação de infraestrutura");
  if (report.db === "ok") {
    await prisma.agentLog.create({
      data: {
        agent: "infraestrutura",
        level,
        message: "Verificação periódica",
        context: report as never,
      },
    });
  }
  return report;
}
