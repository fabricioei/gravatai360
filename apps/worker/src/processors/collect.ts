import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import type { Job } from "bullmq";
import { prisma } from "@g360/database";
import {
  knownAgencyCnpjs,
  linkPncpTwins,
  projectPncpDocument,
  type ProjectionResult,
} from "@g360/database/pncp-projection";
import {
  projectLicitaconContrato,
  projectLicitaconDocument,
} from "@g360/database/licitacon-projection";
import { projectPriceReference } from "@g360/database/price-projection";
import { projectLegislationDocument } from "@g360/database/legislation-projection";
import { projectIbgeSeries } from "@g360/database/ibge-projection";
import { projectAtendeExpenses } from "@g360/database/atende-projection";
import { createPoliteFetch, getCollector, type CollectedRecord } from "@g360/collectors";
import { logger } from "../logger";
import { upsertSourceDocument } from "../persist";

export interface CollectJobData {
  collectionJobId: string;
}

type Projector = (input: {
  municipalityId: string;
  sourceId: string;
  record: CollectedRecord;
}) => Promise<ProjectionResult>;

/** Passo seguinte à gravação do documento bruto: alimenta as tabelas de consulta. */
const PROJECTORS: Record<string, Projector> = {
  "pncp.contratacoes": ({ municipalityId, sourceId, record }) =>
    projectPncpDocument(prisma, { municipalityId, sourceId, ...record }),
  "pncp.contratos": ({ municipalityId, sourceId, record }) =>
    projectPncpDocument(prisma, { municipalityId, sourceId, ...record }),
  "tcers.licitacon.licitacoes": ({ municipalityId, sourceId, record }) =>
    projectLicitaconDocument(prisma, { municipalityId, sourceId, ...record }),
  "tcers.licitacon.contratos": ({ municipalityId, sourceId, record }) =>
    projectLicitaconContrato(prisma, { municipalityId, sourceId, ...record }),
  "tcers.licitacon.precos": ({ municipalityId, sourceId, record }) =>
    projectPriceReference(prisma, { municipalityId, sourceId, ...record }),
  "cespro.legislacao": ({ municipalityId, sourceId, record }) =>
    projectLegislationDocument(prisma, { municipalityId, sourceId, ...record }),
  "ibge.agregados": ({ municipalityId, sourceId, record }) =>
    projectIbgeSeries(prisma, { municipalityId, sourceId, ...record }),
  "atende.despesas": ({ municipalityId, sourceId, record }) =>
    projectAtendeExpenses(prisma, { municipalityId, sourceId, ...record }),
};

export interface CollectionSummary {
  skipped?: boolean;
  dryRun?: boolean;
  seen: number;
  created: number;
  updated: number;
  unchanged: number;
  projected: Record<string, number>;
  issues: string[];
  nextCursor?: string | null;
  sample?: { externalId: string; title?: string; url: string }[];
}

async function resolveMunicipalityId(
  sourceMunicipalityId: string | null,
  cfg: Record<string, unknown>,
): Promise<string | null> {
  if (sourceMunicipalityId) return sourceMunicipalityId;
  const ibge = typeof cfg.ibgeCode === "string" ? cfg.ibgeCode : null;
  if (!ibge) return null;
  const m = await prisma.municipality.findUnique({
    where: { ibgeCode: ibge },
    select: { id: true },
  });
  return m?.id ?? null;
}

/** Execução RUNNING mais antiga que isto é tratada como abandonada (worker caiu). */
export const RUN_LOCK_STALE_MS = 6 * 60 * 60 * 1000;

/** Identifica o processo que abre as execuções (gravado em collection_runs.runner). */
let runner = `cli:${hostname()}:${process.pid}`;

/** O worker permanente se identifica com um id novo a cada início. */
export function useWorkerRunner(): string {
  runner = `worker:${randomUUID()}`;
  return runner;
}

/**
 * Ao iniciar o worker: fecha como FAILED as execuções RUNNING abertas por outro processo do
 * worker (deploy ou queda no meio da coleta). Sem isso, a trava da tarefa só expira depois de
 * RUN_LOCK_STALE_MS e as próximas execuções são puladas. Execuções da linha de comando
 * ("cli:") não são tocadas: podem estar rodando em outro contêiner.
 */
export async function closeOrphanRuns(): Promise<number> {
  const now = new Date();
  const r = await prisma.collectionRun.updateMany({
    where: {
      status: "RUNNING",
      runner: { startsWith: "worker:", not: runner },
    },
    data: {
      status: "FAILED",
      finishedAt: now,
      error: "Execução interrompida: o worker reiniciou (deploy ou queda) antes de terminar.",
    },
  });
  return r.count;
}

/**
 * Trava por tarefa: abre a execução só se não houver outra RUNNING recente da mesma
 * tarefa. A checagem e a criação rodam sob um advisory lock transacional do Postgres,
 * então a execução manual (CLI) e a agendada (fila) não passam juntas.
 */
export async function startRun(jobId: string, attempt: number) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(${`collect:${jobId}`}, 0))) AS l`;
    const busy = await tx.collectionRun.findFirst({
      where: {
        jobId,
        status: "RUNNING",
        startedAt: { gt: new Date(Date.now() - RUN_LOCK_STALE_MS) },
      },
      select: { id: true },
    });
    if (busy) return null;
    return tx.collectionRun.create({
      data: { jobId, status: "RUNNING", attempt, startedAt: new Date(), runner },
    });
  });
}

/**
 * Executa um coletor registrado para uma tarefa (collection_jobs).
 * Com dryRun, só consulta a fonte e devolve o resumo, sem gravar nada.
 */
export async function runCollection(
  collectionJobId: string,
  opts: {
    dryRun?: boolean;
    attempt?: number;
    ignoreDisabled?: boolean;
    /** Espera entre retentativas do coletor (injetável nos testes). */
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<CollectionSummary> {
  const cj = await prisma.collectionJob.findUnique({
    where: { id: collectionJobId },
    include: { source: true },
  });
  const empty: CollectionSummary = {
    seen: 0,
    created: 0,
    updated: 0,
    unchanged: 0,
    projected: {},
    issues: [],
  };
  if (!cj) throw new Error(`Tarefa ${collectionJobId} não encontrada.`);
  if (!opts.ignoreDisabled && (!cj.enabled || cj.paused)) {
    logger.info({ job: cj.id }, "Tarefa desabilitada ou pausada; ignorando.");
    return { ...empty, skipped: true };
  }
  const cfg = { ...((cj.config as Record<string, unknown> | null) ?? {}) };
  const collectorKey = typeof cfg.collector === "string" ? cfg.collector : cj.name;
  const collector = getCollector(collectorKey);
  if (!collector) throw new Error(`Coletor "${collectorKey}" não registrado.`);
  const municipalityId = await resolveMunicipalityId(cj.source.municipalityId, cfg);
  if (collectorKey === "pncp.contratos" && !cfg.cnpjs && municipalityId) {
    cfg.cnpjs = await knownAgencyCnpjs(prisma, municipalityId);
  }
  const cursor = typeof cfg.cursor === "string" ? cfg.cursor : null;
  const fetch = createPoliteFetch({
    minIntervalMs: collector.minRequestIntervalMs,
    timeoutMs: collector.requestTimeoutMs,
    retrySleep: opts.sleep,
  });

  if (opts.dryRun) {
    const result = await collector.run({
      fetch,
      cursor,
      config: cfg,
      sleep: opts.sleep,
      dryRun: true,
    });
    return {
      ...empty,
      dryRun: true,
      seen: result.records.length,
      issues: result.warnings ?? [],
      nextCursor: result.nextCursor,
      sample: result.records
        .slice(0, 5)
        .map((r) => ({ externalId: r.externalId, title: r.title, url: r.url })),
    };
  }

  const run = await startRun(cj.id, opts.attempt ?? 1);
  if (!run) {
    logger.warn({ job: cj.id }, "Já há uma execução desta tarefa em andamento; ignorando.");
    return {
      ...empty,
      skipped: true,
      issues: ["Já há uma execução desta tarefa em andamento (manual ou agendada)."],
    };
  }
  const started = Date.now();
  try {
    const result = await collector.run({ fetch, cursor, config: cfg, sleep: opts.sleep });
    const s: CollectionSummary = {
      ...empty,
      seen: result.records.length,
      issues: [...(result.warnings ?? [])],
    };
    const projector = PROJECTORS[collector.key];
    if (projector && !municipalityId) {
      throw new Error("Município da tarefa não encontrado (defina ibgeCode na configuração).");
    }
    for (const rec of result.records) {
      const outcome = await upsertSourceDocument(cj.sourceId, rec, { municipalityId });
      s[outcome === "created" ? "created" : outcome === "updated" ? "updated" : "unchanged"]++;
      if (projector) {
        // Sempre projeta: idempotente pelo hash e recupera projeções que falharam antes.
        const p = await projector({
          municipalityId: municipalityId!,
          sourceId: cj.sourceId,
          record: rec,
        });
        s.projected[p.outcome] = (s.projected[p.outcome] ?? 0) + 1;
        if (p.issue) s.issues.push(p.issue);
      }
    }
    if (collector.key === "pncp.contratacoes" && municipalityId) {
      // Mesma compra publicada duas vezes no PNCP: recalcula os pares (regra conservadora).
      try {
        s.projected.twins = await linkPncpTwins(prisma, municipalityId);
      } catch (e) {
        s.issues.push(
          `Pares repetidos do PNCP não recalculados: ${e instanceof Error ? e.message : e}`,
        );
      }
    }
    const now = new Date();
    const status = s.issues.length > 0 ? "PARTIAL" : "SUCCEEDED";
    await prisma.$transaction([
      prisma.collectionRun.update({
        where: { id: run.id },
        data: {
          status,
          finishedAt: now,
          durationMs: Date.now() - started,
          itemsSeen: s.seen,
          itemsCreated: s.created,
          itemsUpdated: s.updated,
          itemsSkipped: s.unchanged,
          pendingReview: s.issues.length,
        },
      }),
      ...s.issues.slice(0, 50).map((message) =>
        prisma.agentLog.create({
          data: { runId: run.id, agent: cj.agent, level: "warn", message: message.slice(0, 2000) },
        }),
      ),
      prisma.collectionJob.update({
        where: { id: cj.id },
        data: {
          lastRunAt: now,
          nextRunAt: new Date(now.getTime() + cj.intervalSeconds * 1000),
          // Não grava os CNPJs descobertos: são recalculados a cada execução.
          config: {
            ...((cj.config as object) ?? {}),
            cursor: result.nextCursor ?? cursor,
          },
        },
      }),
      prisma.publicSource.update({
        where: { id: cj.sourceId },
        data: {
          lastCheckedAt: now,
          lastSuccessAt: now,
          health: "HEALTHY",
          ...(s.created + s.updated > 0 ? { lastChangeAt: now } : {}),
        },
      }),
    ]);
    s.nextCursor = result.nextCursor;
    return s;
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
    // Mantém "Próxima" coerente com o agendador mesmo quando a execução falha (o painel mostrava
    // uma data no passado). As novas tentativas do BullMQ não mudam o agendamento.
    const failedAt = new Date();
    await prisma.collectionJob.update({
      where: { id: cj.id },
      data: {
        lastRunAt: failedAt,
        nextRunAt: new Date(failedAt.getTime() + cj.intervalSeconds * 1000),
      },
    });
    await prisma.publicSource.update({
      where: { id: cj.sourceId },
      data: { lastCheckedAt: failedAt, health: "DEGRADED" },
    });
    throw e;
  }
}

/** Processador da fila: BullMQ aplica retry com backoff exponencial quando lança erro. */
export async function processCollect(job: Job<CollectJobData>) {
  return runCollection(job.data.collectionJobId, { attempt: job.attemptsMade + 1 });
}
