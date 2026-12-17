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

/** Erro de rede com a causa real (o `fetch` do Node só diz "fetch failed"). */
export class NetworkError extends Error {
  constructor(
    public readonly host: string,
    public readonly code: string | undefined,
    detail: string,
    attempts: number,
  ) {
    super(
      `Falha de rede ao acessar ${host}${code ? ` (${code})` : ""}: ${detail}` +
        (attempts > 1 ? ` — ${attempts} tentativas` : ""),
    );
    this.name = "NetworkError";
  }
}

const NETWORK_HINTS: Record<string, string> = {
  ENOTFOUND: "o nome do servidor não foi encontrado (DNS)",
  EAI_AGAIN: "falha temporária de DNS",
  ECONNREFUSED: "o servidor recusou a conexão",
  ECONNRESET: "a conexão foi encerrada pelo servidor",
  ETIMEDOUT: "o servidor não respondeu a tempo",
  EHOSTUNREACH: "o servidor está inacessível",
  ENETUNREACH: "a rede do servidor está inacessível",
  UND_ERR_CONNECT_TIMEOUT: "o servidor não aceitou a conexão a tempo",
  UND_ERR_SOCKET: "a conexão caiu durante a resposta",
  UND_ERR_HEADERS_TIMEOUT: "o servidor não respondeu a tempo",
};

/** Lê a causa encadeada (`err.cause`) que o undici guarda e o "fetch failed" esconde. */
export function describeNetworkError(e: unknown): { code?: string; detail: string } {
  let cur: unknown = e;
  let code: string | undefined;
  let detail = e instanceof Error ? e.message : String(e);
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const c = cur as { code?: unknown; message?: unknown; cause?: unknown };
    if (typeof c.code === "string") code = c.code;
    if (typeof c.message === "string" && c.message && c.message !== "fetch failed") {
      detail = c.message;
    }
    cur = c.cause;
  }
  if (code && NETWORK_HINTS[code]) detail = `${NETWORK_HINTS[code]} — ${detail}`;
  return { code, detail };
}

/** Falha de rede antes da resposta (não inclui o nosso próprio timeout nem erros HTTP). */
function isTransientNetworkError(e: unknown, aborted: boolean) {
  if (aborted || e instanceof CircuitOpenError) return false;
  return (
    e instanceof TypeError || (e instanceof Error && Boolean((e as { cause?: unknown }).cause))
  );
}

export function createPoliteFetch(opts: {
  minIntervalMs: number;
  timeoutMs?: number;
  breaker?: CircuitBreaker;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Esperas antes de repetir um GET que falhou na rede (padrão: 5 s e 20 s). */
  networkRetryDelaysMs?: number[];
  /** Espera usada só entre novas tentativas de rede (padrão: a mesma de `sleep`). */
  retrySleep?: (ms: number) => Promise<void>;
}) {
  const last = new Map<string, number>();
  const breaker = opts.breaker ?? new CircuitBreaker();
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const retrySleep = opts.retrySleep ?? sleep;
  const retryDelays = opts.networkRetryDelaysMs ?? [5_000, 20_000];

  async function once(url: string, host: string, init: RequestInit): Promise<Response> {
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
      throw Object.assign(e instanceof Error ? e : new Error(String(e)), {
        aborted: controller.signal.aborted || Boolean(init.signal?.aborted),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return async function politeFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const host = new URL(url).host;
    const method = (init.method ?? "GET").toUpperCase();
    const retries = method === "GET" || method === "HEAD" ? retryDelays : [];
    for (let attempt = 0; ; attempt++) {
      try {
        return await once(url, host, init);
      } catch (e) {
        const aborted = Boolean((e as { aborted?: boolean }).aborted);
        if (!isTransientNetworkError(e, aborted)) throw e;
        if (attempt < retries.length && !breaker.isOpen(host)) {
          await retrySleep(retries[attempt]!);
          continue;
        }
        const { code, detail } = describeNetworkError(e);
        throw new NetworkError(host, code, detail, attempt + 1);
      }
    }
  };
}
