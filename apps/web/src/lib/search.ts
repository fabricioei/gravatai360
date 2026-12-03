import "server-only";
import { OPENAI_EMBEDDING_MODEL, openAIEmbedder } from "@g360/ai";
import { prisma } from "@g360/database";
import { siteSearch, type SearchHit, type SearchKind } from "@g360/database/search";
import { fuseHits, semanticSearch } from "@g360/database/semantic";

/**
 * Busca do site: textual (sempre) + por significado (quando houver OPENAI_API_KEY e o índice estiver
 * pronto). A busca por significado nunca é obrigatória: se a API demorar ou falhar, fica só a textual.
 * Só a pergunta digitada vai para a API de embeddings; nada de dados pessoais de quem pesquisa.
 */
export function semanticConfig() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.SEMANTIC_SEARCH_ENABLED === "false") return null;
  const maxDistance = Number(process.env.SEMANTIC_MAX_DISTANCE);
  return {
    apiKey,
    model: process.env.OPENAI_EMBEDDING_MODEL || OPENAI_EMBEDDING_MODEL,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    maxDistance: Number.isFinite(maxDistance) && maxDistance > 0 ? maxDistance : 0.6,
  };
}

export function semanticEnabled() {
  return semanticConfig() !== null;
}

const HIDE_DEMO = process.env.NODE_ENV === "production";

export async function searchSite(
  municipalityId: string,
  query: string,
  opts: { limit?: number; kinds?: SearchKind[] } = {},
): Promise<SearchHit[]> {
  const limit = opts.limit ?? 30;
  const textual = siteSearch(prisma, municipalityId, query, {
    limit,
    kinds: opts.kinds,
    hideDemo: HIDE_DEMO,
  });
  const cfg = semanticConfig();
  if (!cfg || query.trim().length < 3) return textual;
  const semantic = (async () => {
    try {
      const embed = openAIEmbedder({ ...cfg, timeoutMs: 3_000 });
      const { vectors } = await embed([query.trim().slice(0, 200)]);
      return await semanticSearch(prisma, municipalityId, vectors[0]!, {
        model: cfg.model,
        kinds: opts.kinds,
        limit: Math.min(limit, 20),
        maxDistance: cfg.maxDistance,
        hideDemo: HIDE_DEMO,
      });
    } catch (e) {
      console.warn(
        "Busca por significado indisponível; usando só a textual:",
        (e as Error).message,
      );
      return [];
    }
  })();
  const [t, s] = await Promise.all([textual, semantic]);
  return s.length ? fuseHits([t, s], limit) : t;
}
