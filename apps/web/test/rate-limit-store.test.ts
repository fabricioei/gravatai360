import { Redis } from "ioredis";
import { afterAll, describe, expect, it } from "vitest";
import { memoryRateLimitStore, redisRateLimitStore } from "../src/lib/rate-limit-store";

// Redis real e isolado (banco 15), como nos testes do worker.
const redis = new Redis(process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15");
const prefix = `teste-rl-${Date.now()}:`;
afterAll(async () => {
  const keys = await redis.keys(`${prefix}*`);
  if (keys.length) await redis.del(...keys);
  redis.disconnect();
});

describe("limite de tentativas do login", () => {
  it("no Redis: libera até o máximo, bloqueia depois e informa a espera", async () => {
    const store = redisRateLimitStore(redis, { prefix });
    const rule = { window: 60, max: 3 };
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await store.consume("1.2.3.4|/sign-in/email", rule));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.retryAfter).toBeGreaterThan(0);
    expect(results[3]!.retryAfter).toBeLessThanOrEqual(60);
    // outra chave não é afetada
    expect((await store.consume("5.6.7.8|/sign-in/email", rule)).allowed).toBe(true);
    // a contagem é compartilhada por outra instância do site (mesmo Redis)
    const other = redisRateLimitStore(redis, { prefix });
    expect((await other.consume("1.2.3.4|/sign-in/email", rule)).allowed).toBe(false);
  });

  it("janela expira no Redis", async () => {
    const store = redisRateLimitStore(redis, { prefix });
    const rule = { window: 1, max: 1 };
    expect((await store.consume("janela", rule)).allowed).toBe(true);
    expect((await store.consume("janela", rule)).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 1_100));
    expect((await store.consume("janela", rule)).allowed).toBe(true);
  });

  it("Redis fora do ar: cai para a memória em vez de travar o login", async () => {
    const errors: unknown[] = [];
    const broken = { eval: async () => Promise.reject(new Error("ECONNREFUSED")) };
    const store = redisRateLimitStore(broken, { prefix, onError: (e) => errors.push(e) });
    const rule = { window: 60, max: 1 };
    expect((await store.consume("x", rule)).allowed).toBe(true);
    expect((await store.consume("x", rule)).allowed).toBe(false);
    expect(errors).toHaveLength(2);
  });

  it("memória: janela fixa", async () => {
    let t = 0;
    const store = memoryRateLimitStore(() => t);
    const rule = { window: 10, max: 2 };
    expect((await store.consume("k", rule)).allowed).toBe(true);
    expect((await store.consume("k", rule)).allowed).toBe(true);
    expect(await store.consume("k", rule)).toEqual({ allowed: false, retryAfter: 10 });
    t = 10_000;
    expect((await store.consume("k", rule)).allowed).toBe(true);
  });
});
