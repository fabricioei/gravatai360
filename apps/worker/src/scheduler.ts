import type { Queue } from "bullmq";
import { prisma } from "@g360/database";
import { logger } from "./logger";
import { isAgentQueue } from "./queues";

/**
 * Sincroniza as tarefas configuradas no painel (collection_jobs) com os agendadores
 * persistentes do BullMQ (armazenados no Redis). Tarefas pausadas/desabilitadas são removidas.
 */
export async function syncSchedulers(queues: Map<string, Queue>) {
  const jobs = await prisma.collectionJob.findMany();
  const wanted = new Set<string>();
  for (const j of jobs) {
    if (!isAgentQueue(j.agent)) {
      logger.warn({ job: j.id, agent: j.agent }, "Agente desconhecido; tarefa ignorada.");
      continue;
    }
    const queue = queues.get(j.agent)!;
    const schedulerId = `collect:${j.id}`;
    if (j.enabled && !j.paused) {
      wanted.add(schedulerId);
      await queue.upsertJobScheduler(
        schedulerId,
        { every: Math.max(60, j.intervalSeconds) * 1000 },
        { name: "collect", data: { collectionJobId: j.id } },
      );
    }
  }
  for (const [, q] of queues) {
    const schedulers = await q.getJobSchedulers();
    for (const s of schedulers) {
      if (s.key.startsWith("collect:") && !wanted.has(s.key)) {
        await q.removeJobScheduler(s.key);
        logger.info({ scheduler: s.key }, "Agendamento removido (pausado ou desabilitado).");
      }
    }
  }
  return wanted.size;
}
