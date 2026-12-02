import { describe, expect, it } from "vitest";
import { CircuitBreaker, CircuitOpenError, createPoliteFetch, USER_AGENT } from "../src/http";

describe("CircuitBreaker", () => {
  it("abre após N falhas e fecha após o cooldown", () => {
    let t = 0;
    const b = new CircuitBreaker(3, 1000, () => t);
    b.failure("h");
    b.failure("h");
    expect(b.isOpen("h")).toBe(false);
    b.failure("h");
    expect(b.isOpen("h")).toBe(true);
    expect(() => b.check("h")).toThrow(CircuitOpenError);
    t = 1001;
    expect(b.isOpen("h")).toBe(false);
  });
  it("sucesso zera falhas", () => {
    const b = new CircuitBreaker(2, 1000);
    b.failure("h");
    b.success("h");
    b.failure("h");
    expect(b.isOpen("h")).toBe(false);
  });
});

describe("politeFetch", () => {
  it("identifica o coletor e respeita intervalo por host", async () => {
    const calls: { url: string; ua: string | null }[] = [];
    const slept: number[] = [];
    const f = createPoliteFetch({
      minIntervalMs: 500,
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), ua: new Headers(init?.headers).get("User-Agent") });
        return new Response("ok");
      },
      sleep: async (ms) => {
        slept.push(ms);
      },
    });
    await f("https://a.example/1");
    await f("https://a.example/2");
    await f("https://b.example/1");
    expect(calls).toHaveLength(3);
    expect(calls[0]!.ua).toBe(USER_AGENT);
    expect(slept.length).toBe(1); // só o 2º pedido ao mesmo host esperou
  });
  it("conta 5xx como falha no circuito", async () => {
    const breaker = new CircuitBreaker(2, 60_000);
    const f = createPoliteFetch({
      minIntervalMs: 0,
      breaker,
      fetchImpl: async () => new Response("x", { status: 503 }),
    });
    await f("https://c.example/");
    await f("https://c.example/");
    await expect(f("https://c.example/")).rejects.toBeInstanceOf(CircuitOpenError);
  });
});
