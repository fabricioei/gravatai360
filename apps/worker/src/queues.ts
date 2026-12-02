import { Queue, type DefaultJobOptions } from "bullmq";
import { Redis } from "ioredis";
import { config } from "./config";

/** Filas separadas por finalidade (um agente = uma fila) + dead-letter. */
export const AGENT_QUEUES = [
  "legislativo",
  "executivo",
  "financeiro",
  "tributario",
  "licitacoes",
  "obras",
  "comunicacao",
  "editorial",
  "verificador",
  "participacao",
  "infraestrutura",
] as const;
export type AgentQueue = (typeof AGENT_QUEUES)[number];
export const DLQ = "dead-letter";

export const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 30_000 }, // 30s, 60s, 120s, 240s, 480s
  removeOnComplete: { age: 7 * 86400, count: 1000 },
  removeOnFail: { age: 30 * 86400 },
};

export function createConnection() {
  // maxRetriesPerRequest: null é exigido pelos Workers do BullMQ.
  return new Redis(config.redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: true });
}

export function createQueues(connection: Redis) {
  const queues = new Map<string, Queue>();
  for (const name of [...AGENT_QUEUES, DLQ]) {
    queues.set(
      name,
      new Queue(name, {
        connection,
        prefix: config.prefix,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    );
  }
  return queues;
}

export function isAgentQueue(v: string): v is AgentQueue {
  return (AGENT_QUEUES as readonly string[]).includes(v);
}
