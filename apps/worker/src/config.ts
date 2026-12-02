import "dotenv/config";

export const config = {
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  healthPort: Number(process.env.WORKER_HEALTH_PORT ?? 8081),
  concurrency: Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 2)),
  schedulerSyncMs: Number(process.env.WORKER_SCHEDULER_SYNC_MS ?? 60_000),
  infraHeartbeatMs: Number(process.env.WORKER_INFRA_HEARTBEAT_MS ?? 5 * 60_000),
  prefix: process.env.QUEUE_PREFIX ?? "g360",
};
