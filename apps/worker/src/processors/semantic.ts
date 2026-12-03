import { OPENAI_EMBEDDING_MODEL, openAIEmbedder } from "@g360/ai";
import { prisma } from "@g360/database";
import { indexEmbeddings, type IndexResult } from "@g360/database/semantic";
import { logger } from "../logger";

/**
 * Agente editorial: mantém o índice da busca por significado. Só roda com OPENAI_API_KEY.
 * Cada execução indexa no máximo SEMANTIC_INDEX_LIMIT registros (padrão 500), para o custo ficar previsível;
 * o resto fica para a próxima hora.
 */
export function semanticIndexConfig() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.SEMANTIC_SEARCH_ENABLED === "false") return null;
  return {
    apiKey,
    model: process.env.OPENAI_EMBEDDING_MODEL || OPENAI_EMBEDDING_MODEL,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    limit: Number(process.env.SEMANTIC_INDEX_LIMIT) || 500,
  };
}

export async function runSemanticIndex(opts: { limit?: number } = {}): Promise<IndexResult | null> {
  const cfg = semanticIndexConfig();
  if (!cfg) return null;
  const started = Date.now();
  const result = await indexEmbeddings(prisma, openAIEmbedder(cfg), {
    model: cfg.model,
    limit: opts.limit ?? cfg.limit,
    hideDemo: process.env.NODE_ENV === "production",
  });
  const context = { ...result, model: cfg.model, durationMs: Date.now() - started };
  logger.info(context, "Índice da busca por significado atualizado");
  await prisma.agentLog.create({
    data: {
      agent: "editorial",
      level: "info",
      message: `Busca por significado: ${result.indexed} registros indexados`,
      context,
    },
  });
  return result;
}
