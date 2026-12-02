import type { Job } from "bullmq";
import { prisma } from "@g360/database";
import { createPoliteFetch, getCollector } from "@g360/collectors";
import { logger } from "../logger";
import { upsertSourceDocument } from "../persist";

export interface CollectJobData {
  collectionJobId: string;
}

/** Executa um coletor registrado, registrando a execução (CollectionRun) e logs do agente. */
export async function processCollect(job: Job<CollectJobData>) {
  const cj = await prisma.collectionJob.findUnique({
    where: { id: job.data.collectionJobId },
    include: { source: true },
  });
  if (!cj || !cj.enabled || cj.paused) {
    logger.info({ jobId: job.id }, "Tarefa desabilitada ou pausada; ignorando.");
    return { skipped: true };
  }
  const collectorKey = (cj.config as { collector?: string } | null)?.collector ?? cj.name;
  const collector = getCollector(collectorKey);
  const run = await prisma.collectionRun.create({
    data: { jobId: cj.id, status: "RUNNING", attempt: job.attemptsMade + 1, startedAt: new Date() },
  });
  const started = Date.now();
  try {
    if (!collector) throw new Error(`Coletor "${collectorKey}" não registrado.`);
    const fetch = createPoliteFetch({ minIntervalMs: collector.minRequestIntervalMs });
    const cursor = (cj.config as { cursor?: string } | null)?.cursor ?? null;
    const result = await collector.run({ fetch, cursor });
    let created = 0,
      updated = 0,
      skipped = 0;
    for (const rec of result.records) {
      const outcome = await upsertSourceDocument(cj.sourceId, rec, {
        municipalityId: cj.source.municipalityId,
      });
      if (outcome === "created") created++;
      else if (outcome === "updated") updated++;
      else skipped++;
    }
    const now = new Date();
    await prisma.$transaction([
      prisma.collectionRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCEEDED",
          finishedAt: now,
          durationMs: Date.now() - started,
          itemsSeen: result.records.length,
          itemsCreated: created,
          itemsUpdated: updated,
          itemsSkipped: skipped,
          pendingReview: created + updated,
        },
      }),
      prisma.collectionJob.update({
        where: { id: cj.id },
        data: {
          lastRunAt: now,
          nextRunAt: new Date(now.getTime() + cj.intervalSeconds * 1000),
          config: { ...((cj.config as object) ?? {}), cursor: result.nextCursor ?? cursor },
        },
      }),
      prisma.publicSource.update({
        where: { id: cj.sourceId },
        data: {
          lastCheckedAt: now,
          lastSuccessAt: now,
          health: "HEALTHY",
          ...(created + updated > 0 ? { lastChangeAt: now } : {}),
        },
      }),
    ]);
    return { created, updated, skipped };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await prisma.collectionRun.update({
      where: { id: run.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        durationMs: Date.now() - started,
        error: message.slice(0, 2000),
      },
    });
    await prisma.agentLog.create({
      data: { runId: run.id, agent: cj.agent, level: "error", message: message.slice(0, 2000) },
    });
    await prisma.publicSource.update({
      where: { id: cj.sourceId },
      data: { lastCheckedAt: new Date(), health: "DEGRADED" },
    });
    throw e; // BullMQ aplica retry com backoff exponencial
  }
}
