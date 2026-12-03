import "server-only";

/** Rascunhos de resumo usam a OpenAI (mesma chave do Gravi). Sem chave, o painel explica e não gera. */
export function summaryAiConfig() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.SUMMARIES_ENABLED === "false") return null;
  return {
    apiKey,
    model: process.env.SUMMARY_MODEL || process.env.OPENAI_MODEL || undefined,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    reasoningEffort: process.env.OPENAI_REASONING_EFFORT || undefined,
    timeoutMs: 60_000,
  };
}

/** Teto de rascunhos por dia (protege o custo). */
export const SUMMARY_DAILY_LIMIT = Number(process.env.SUMMARY_DAILY_LIMIT) || 100;
