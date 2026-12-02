/**
 * Cliente HTTP "educado" para fontes públicas: rate limit por host, timeout,
 * retentativa só em erros transitórios e circuit breaker.
 */
export class CircuitOpenError extends Error {
  constructor(
    host: string,
    public readonly retryAt: number,
  ) {
    super(`Circuito aberto para ${host} até ${new Date(retryAt).toISOString()}`);
  }
}

export interface CircuitState {
  failures: number;
  openUntil: number;
}

export class CircuitBreaker {
  private readonly state = new Map<string, CircuitState>();
  constructor(
    private readonly threshold = 5,
    private readonly cooldownMs = 5 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string) {
    const s = this.state.get(key);
    if (s && s.openUntil > this.now()) throw new CircuitOpenError(key, s.openUntil);
  }
  success(key: string) {
    this.state.delete(key);
  }
  failure(key: string) {
    const s = this.state.get(key) ?? { failures: 0, openUntil: 0 };
    s.failures += 1;
    if (s.failures >= this.threshold) {
      s.openUntil = this.now() + this.cooldownMs;
      s.failures = 0;
    }
    this.state.set(key, s);
  }
  isOpen(key: string) {
    const s = this.state.get(key);
    return Boolean(s && s.openUntil > this.now());
  }
}

export const USER_AGENT = "Gravatai360-Coletor/0.1 (+https://gravatai360.com.br/fontes)";

export function createPoliteFetch(opts: {
  minIntervalMs: number;
  timeoutMs?: number;
  breaker?: CircuitBreaker;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}) {
  const last = new Map<string, number>();
  const breaker = opts.breaker ?? new CircuitBreaker();
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));

  return async function politeFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const host = new URL(url).host;
    breaker.check(host);
    const wait = (last.get(host) ?? 0) + opts.minIntervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    last.set(host, Date.now());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30_000);
    try {
      const res = await doFetch(url, {
        ...init,
        signal: init.signal ?? controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json, text/csv, text/html;q=0.8, */*;q=0.5",
          ...(init.headers ?? {}),
        },
      });
      if (res.status >= 500 || res.status === 429) breaker.failure(host);
      else breaker.success(host);
      return res;
    } catch (e) {
      breaker.failure(host);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };
}
