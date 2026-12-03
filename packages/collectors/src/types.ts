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
  /** Espera injetável entre retentativas (testes). */
  sleep?: (ms: number) => Promise<void>;
  signal?: AbortSignal;
  /** Simulação (`pnpm coletar` sem --gravar): coletores longos podem ler só uma amostra. */
  dryRun?: boolean;
}

export interface CollectorResult<T = unknown> {
  records: CollectedRecord<T>[];
  nextCursor?: string | null;
  /**
   * Avisos de coleta incompleta (ex.: a fonte parou de responder no meio do período).
   * Os registros devolvidos são gravados e o cursor avança só até onde a coleta chegou.
   */
  warnings?: string[];
}

export interface Collector<T = unknown> {
  /** Identificador estável (ex.: "pncp.contratacoes"). */
  key: string;
  sourceSlug: string;
  agent: string;
  description: string;
  /** Intervalo mínimo entre requisições à fonte, em ms. */
  minRequestIntervalMs: number;
  /** Tempo limite por requisição, em ms, para fontes lentas. Padrão do cliente: 30 s. */
  requestTimeoutMs?: number;
  run(ctx: CollectorContext): Promise<CollectorResult<T>>;
}
