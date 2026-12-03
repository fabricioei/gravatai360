import { OpenAIHttpError } from "./openai";

/**
 * Embeddings pela API da OpenAI, para a busca por significado.
 * O modelo padrão aceita `dimensions`, então pedimos 1024 (a coluna vector(1024), ADR-0005).
 * Sem SDK: um POST com fetch, como no Gravi.
 */
export const OPENAI_EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1024;

export interface EmbeddingConfig {
  apiKey: string;
  model?: string;
  baseURL?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function openAIEmbedder(config: EmbeddingConfig) {
  const model = config.model || OPENAI_EMBEDDING_MODEL;
  const doFetch = config.fetchImpl ?? fetch;
  const base = (config.baseURL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  return async (texts: string[]): Promise<{ vectors: number[][]; tokens: number }> => {
    if (texts.length === 0) return { vectors: [], tokens: 0 };
    const res = await doFetch(`${base}/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model,
        input: texts,
        dimensions: EMBEDDING_DIMENSIONS,
        encoding_format: "float",
      }),
      signal: AbortSignal.timeout(config.timeoutMs ?? 30_000),
    });
    if (!res.ok) throw new OpenAIHttpError(res.status);
    const data = (await res.json().catch(() => null)) as {
      data?: { index?: number; embedding?: number[] }[];
      usage?: { total_tokens?: number; prompt_tokens?: number };
    } | null;
    const items = [...(data?.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (items.length !== texts.length) throw new Error("Resposta de embeddings incompleta.");
    const vectors = items.map((d) => {
      const v = d.embedding;
      if (!Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS)
        throw new Error("Embedding com tamanho inesperado.");
      return v;
    });
    return { vectors, tokens: data?.usage?.total_tokens ?? data?.usage?.prompt_tokens ?? 0 };
  };
}
