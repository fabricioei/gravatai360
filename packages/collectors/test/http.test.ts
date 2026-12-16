import { describe, expect, it } from "vitest";
import {
  CircuitBreaker,
  CircuitOpenError,
  createPoliteFetch,
  NetworkError,
  USER_AGENT,
} from "../src/http";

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

describe("politeFetch: falhas de rede", () => {
  const fetchFailed = (code: string, message: string) =>
    Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error(message), { code }),
    });

  it("repete o GET e mostra a causa real em vez de 'fetch failed'", async () => {
    let calls = 0;
    const slept: number[] = [];
    const f = createPoliteFetch({
      minIntervalMs: 0,
      networkRetryDelaysMs: [1, 2],
      sleep: async (ms) => {
        slept.push(ms);
      },
      fetchImpl: async () => {
        calls++;
        throw fetchFailed("ENOTFOUND", "getaddrinfo ENOTFOUND dados.example");
      },
    });
    const err = await f("https://dados.example/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect(calls).toBe(3);
    expect(slept).toEqual([1, 2]);
    expect(String((err as Error).message)).toContain("dados.example (ENOTFOUND)");
    expect(String((err as Error).message)).toContain("DNS");
    expect(String((err as Error).message)).not.toContain("fetch failed");
  });

  it("recupera quando a rede volta na 2ª tentativa", async () => {
    let calls = 0;
    const f = createPoliteFetch({
      minIntervalMs: 0,
      networkRetryDelaysMs: [1],
      sleep: async () => {},
      fetchImpl: async () => {
        if (++calls === 1) throw fetchFailed("ECONNRESET", "read ECONNRESET");
        return new Response("ok");
      },
    });
    expect(await (await f("https://r.example/")).text()).toBe("ok");
    expect(calls).toBe(2);
  });

  it("não repete POST nem o próprio timeout", async () => {
    let calls = 0;
    const f = createPoliteFetch({
      minIntervalMs: 0,
      networkRetryDelaysMs: [1, 1],
      sleep: async () => {},
      fetchImpl: async () => {
        calls++;
        throw fetchFailed("ECONNREFUSED", "connect ECONNREFUSED");
      },
    });
    await expect(f("https://p.example/", { method: "POST" })).rejects.toBeInstanceOf(NetworkError);
    expect(calls).toBe(1);

    const ac = new AbortController();
    ac.abort();
    let tcalls = 0;
    const g = createPoliteFetch({
      minIntervalMs: 0,
      networkRetryDelaysMs: [1, 1],
      sleep: async () => {},
      fetchImpl: async () => {
        tcalls++;
        throw new DOMException("This operation was aborted", "AbortError");
      },
    });
    await expect(g("https://t.example/", { signal: ac.signal })).rejects.toThrow(/aborted/);
    expect(tcalls).toBe(1);
  });
});
