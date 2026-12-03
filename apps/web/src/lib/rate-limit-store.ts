import { Redis } from "ioredis";

/**
 * Limite de tentativas do login (Better Auth) guardado no Redis, para valer entre reinícios e entre várias
 * instâncias do site. Janela fixa: o primeiro acesso cria a chave com validade = janela.
 * Se o Redis cair, usa um contador em memória (mesmo comportamento de antes) em vez de travar o login.
 */
const CONSUME = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
return {n, ttl}`;

type Rule = { window: number; max: number };
export interface RateLimitStore {
  consume(key: string, rule: Rule): Promise<{ allowed: boolean; retryAfter: number | null }>;
}

export function memoryRateLimitStore(now = () => Date.now()): RateLimitStore {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    async consume(key, rule) {
      const t = now();
      const cur = hits.get(key);
      if (!cur || cur.resetAt <= t) {
        hits.set(key, { count: 1, resetAt: t + rule.window * 1000 });
        return { allowed: true, retryAfter: null };
      }
      if (cur.count >= rule.max)
        return { allowed: false, retryAfter: Math.ceil((cur.resetAt - t) / 1000) };
      cur.count++;
      return { allowed: true, retryAfter: null };
    },
  };
}

export function redisRateLimitStore(
  redis: Pick<Redis, "eval">,
  opts: { prefix?: string; fallback?: RateLimitStore; onError?: (e: unknown) => void } = {},
): RateLimitStore {
  const prefix = opts.prefix ?? "g360:auth-rl:";
  const fallback = opts.fallback ?? memoryRateLimitStore();
  return {
    async consume(key, rule) {
      try {
        const [n, ttl] = (await redis.eval(CONSUME, 1, prefix + key, String(rule.window))) as [
          number,
          number,
        ];
        if (n <= rule.max) return { allowed: true, retryAfter: null };
        return { allowed: false, retryAfter: ttl > 0 ? ttl : rule.window };
      } catch (e) {
        opts.onError?.(e);
        return fallback.consume(key, rule);
      }
    },
  };
}

let shared: RateLimitStore | undefined;
/** Redis se REDIS_URL existir; senão, memória (desenvolvimento e testes E2E). */
export function authRateLimitStore(): RateLimitStore {
  if (shared) return shared;
  const url = process.env.REDIS_URL;
  if (!url) return (shared = memoryRateLimitStore());
  const redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2_000,
  });
  redis.on("error", () => {});
  let warned = false;
  return (shared = redisRateLimitStore(redis, {
    prefix: `${process.env.QUEUE_PREFIX ?? "g360"}:auth-rl:`,
    onError: (e) => {
      if (warned) return;
      warned = true;
      console.warn(
        "Redis indisponível para o limite de login; usando memória:",
        (e as Error).message,
      );
    },
  }));
}
