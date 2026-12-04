import { Worker, type Job } from "bullmq";
import { prisma } from "@g360/database";
import { config } from "./config";
import { logger } from "./logger";
import { AGENT_QUEUES, DLQ, createConnection, createQueues } from "./queues";
import {
  closeOrphanRuns,
  processCollect,
  useWorkerRunner,
  type CollectJobData,
} from "./processors/collect";
import { runInfraCheck } from "./processors/infra";
import { runSemanticIndex, semanticIndexConfig } from "./processors/semantic";
import { syncSchedulers } from "./scheduler";
import { startHealthServer, type HealthState } from "./health";

/**
 * Worker permanente do Gravataí360 (roda no VPS via Docker Compose; nunca em serverless).
 */
async function main() {
  // Antes de pegar tarefas: libera as travas das execuções que o worker anterior deixou abertas.
  useWorkerRunner();
  const orphans = await closeOrphanRuns();
  if (orphans > 0) logger.warn({ orphans }, "Execuções abandonadas pelo worker anterior fechadas");
  const connection = createConnection();
  const queues = createQueues(connection);
  const state: HealthState = { startedAt: new Date(), shuttingDown: false };
  const health = startHealthServer(config.healthPort, state);

  const workers = AGENT_QUEUES.map(
    (name) =>
      new Worker(
        name,
        async (job: Job) => {
          if (job.name === "collect") return processCollect(job as Job<CollectJobData>);
          if (job.name === "infra-check") return runInfraCheck(connection, queues);
          if (job.name === "semantic-index") return runSemanticIndex();
          throw new Error(`Tipo de tarefa desconhecido: ${job.name}`);
        },
        {
          connection: createConnection(),
          prefix: config.prefix,
          concurrency: config.concurrency,
          // Limite global por fila: protege as fontes externas.
          limiter: { max: 10, duration: 60_000 },
        },
      ),
  );

  // Dead-letter: tarefas que esgotaram as tentativas vão para a fila DLQ para análise humana.
  for (const w of workers) {
    w.on("failed", async (job, err) => {
      if (!job) return;
      const attempts = job.opts.attempts ?? 1;
      logger.warn(
        { queue: w.name, jobId: job.id, attempt: job.attemptsMade, err: err.message },
        "Tarefa falhou",
      );
      if (job.attemptsMade >= attempts) {
        await queues
          .get(DLQ)!
          .add(
            "dead",
            { queue: w.name, jobId: job.id, name: job.name, data: job.data, error: err.message },
            { jobId: `${w.name}:${job.id}:${job.attemptsMade}` },
          );
        logger.error({ queue: w.name, jobId: job.id }, "Tarefa movida para a dead-letter queue");
      }
    });
    w.on("error", (err) => logger.error({ queue: w.name, err: err.message }, "Erro no worker"));
  }

  // Agendamento persistente do agente de infraestrutura.
  await queues
    .get("infraestrutura")!
    .upsertJobScheduler("infra-check", { every: config.infraHeartbeatMs }, { name: "infra-check" });
  state.lastInfra = await runInfraCheck(connection, queues);

  // Índice da busca por significado: de hora em hora, só com OPENAI_API_KEY.
  if (semanticIndexConfig()) {
    await queues
      .get("editorial")!
      .upsertJobScheduler(
        "semantic-index",
        { every: Number(process.env.SEMANTIC_INDEX_EVERY_MS) || 3_600_000 },
        { name: "semantic-index" },
      );
  } else {
    await queues.get("editorial")!.removeJobScheduler("semantic-index");
  }

  const sync = async () => {
    try {
      const n = await syncSchedulers(queues);
      logger.info({ active: n }, "Agendamentos sincronizados");
      state.lastInfra = await runInfraCheck(connection, queues);
    } catch (e) {
      logger.error({ err: (e as Error).message }, "Falha ao sincronizar agendamentos");
    }
  };
  await sync();
  const timer = setInterval(sync, config.schedulerSyncMs);

  logger.info({ queues: AGENT_QUEUES.length, port: config.healthPort }, "Worker iniciado");

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Encerrando com segurança…");
    state.shuttingDown = true;
    clearInterval(timer);
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([...queues.values()].map((q) => q.close()));
    await prisma.$disconnect();
    connection.disconnect();
    health.close();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((e) => {
  logger.fatal({ err: (e as Error).message }, "Falha ao iniciar o worker");
  process.exit(1);
});
