import type Anthropic from "@anthropic-ai/sdk";
import { GRAVI_SYSTEM } from "./prompt";
import { Evidence, graviTools, type FinalAnswer, type GraviDeps } from "./tools";
import { verifyAnswer } from "./verifier";

export interface GraviConfig {
  /** Modelo; padrão claude-opus-5-5. */
  model?: string;
  /** Esforço de raciocínio (low | medium | high). */
  effort?: "low" | "medium" | "high";
  /** Máximo de voltas de ferramentas por pergunta. */
  maxIterations?: number;
}

export type GraviStatus = "answered" | "insufficient" | "unverified" | "refused" | "error";

export interface GraviResult {
  status: GraviStatus;
  answer: string | null;
  sources: string[];
  period: string | null;
  problems: string[];
  model: string;
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
}

export const DEFAULT_MODEL = "claude-opus-5-5";

/**
 * Responde uma pergunta usando só os dados do site, via ferramentas, e passa a resposta pelo
 * verificador. Se o verificador reprovar, a resposta NÃO é mostrada (status "unverified").
 */
export async function askGravi(
  client: Anthropic,
  question: string,
  deps: GraviDeps,
  config: GraviConfig = {},
): Promise<GraviResult> {
  const model = config.model || DEFAULT_MODEL;
  const evidence = new Evidence();
  const out: { final?: FinalAnswer } = {};
  const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
  const runner = client.beta.messages.toolRunner({
    model,
    max_tokens: 8000,
    max_iterations: config.maxIterations ?? 6,
    thread: false,
    // Se o modelo principal recusar por política, a API repete a pergunta num modelo alternativo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    ...(config.effort ? { output_config: { effort: config.effort } } : {}),
    cache_control: { type: "ephemeral" },
    system: GRAVI_SYSTEM,
    tools: graviTools(deps, evidence, out),
    messages: [{ role: "user", content: question.slice(0, 1000) }],
  });
  let last: Anthropic.Beta.BetaMessage | null = null;
  for await (const message of runner) {
    last = message;
    usage.inputTokens += message.usage.input_tokens ?? 0;
    usage.outputTokens += message.usage.output_tokens ?? 0;
    usage.cacheReadTokens += message.usage.cache_read_input_tokens ?? 0;
    if (out.final) break;
  }
  const base = { model: last?.model ?? model, usage };
  if (last?.stop_reason === "refusal" && !out.final) {
    return { ...base, status: "refused", answer: null, sources: [], period: null, problems: [] };
  }
  if (!out.final) {
    return {
      ...base,
      status: "error",
      answer: null,
      sources: [],
      period: null,
      problems: ["O assistente terminou sem entregar uma resposta."],
    };
  }
  const f = out.final;
  const sources = [...new Set(f.fontes)];
  const check = verifyAnswer({
    answer: f.resposta,
    sources,
    insufficient: f.dados_insuficientes,
    allowedUrls: evidence.urls,
    evidence: evidence.text,
  });
  return {
    ...base,
    status: !check.ok ? "unverified" : f.dados_insuficientes ? "insufficient" : "answered",
    answer: f.resposta,
    sources,
    period: f.periodo_referencia || null,
    problems: check.problems,
  };
}
