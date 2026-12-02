import { defineConfig } from "vitest/config";

// Testes de integração usam banco e Redis reais e isolados (TEST_DATABASE_URL / TEST_REDIS_URL).
export default defineConfig({
  test: {
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgresql://gravatai:gravatai_dev@localhost:5432/gravatai360_test",
      REDIS_URL: process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15",
      QUEUE_PREFIX: "g360test",
      LOG_LEVEL: "silent",
    },
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
