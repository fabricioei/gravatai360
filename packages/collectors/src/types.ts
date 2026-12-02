/**
 * Contrato dos coletores. Cada coletor:
 *  - usa somente endpoints documentados e validados (registrados em DATA_SOURCES.md);
 *  - nunca contorna autenticação, CAPTCHA ou controles de acesso;
 *  - devolve registros brutos + id externo + URL original; a persistência,
 *    deduplicação (hash) e versionamento ficam no worker.
 */
export interface CollectedRecord<T = unknown> {
  externalId: string;
  url: string;
  publishedAt?: Date;
  title?: string;
  data: T;
}

export interface CollectorContext {
  /** fetch com rate limiting, User-Agent identificado, timeout e circuit breaker. */
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Cursor salvo da última execução bem-sucedida (ex.: data, página, ETag). */
  cursor?: string | null;
  /** Configuração da tarefa (collection_jobs.config), ex.: ibgeCode, startDate. */
  config?: Record<string, unknown>;
  /** Relógio injetável (testes). */
  now?: () => Date;
  signal?: AbortSignal;
}

export interface CollectorResult<T = unknown> {
  records: CollectedRecord<T>[];
  nextCursor?: string | null;
}

export interface Collector<T = unknown> {
  /** Identificador estável (ex.: "pncp.contratacoes"). */
  key: string;
  sourceSlug: string;
  agent: string;
  description: string;
  /** Intervalo mínimo entre requisições à fonte, em ms. */
  minRequestIntervalMs: number;
  run(ctx: CollectorContext): Promise<CollectorResult<T>>;
}
