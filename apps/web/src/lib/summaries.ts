import "server-only";
import {
  draftPlainSummaryOpenAI,
  draftPlainSummaryWebhook,
  type SummaryDraft,
  type SummaryInput,
} from "@g360/ai";

export interface SummaryOpenAIConfig {
  apiKey: string;
  model?: string;
  baseURL?: string;
  reasoningEffort?: string;
  timeoutMs: number;
}

export interface SummaryAiConfig {
  /** Quem escreve o rascunho primeiro. */
  provider: "openbot" | "openai";
  openbot: { url: string; token: string; timeoutMs: number } | null;
  /** OpenAI: provedor principal ou reserva quando o OpenBot não responde. */
  openai: SummaryOpenAIConfig | null;
}

/**
 * Quem escreve os rascunhos de resumo:
 *  - SUMMARY_PROVIDER=openbot: o OpenBot pelo mesmo webhook do Gravi (OPENBOT_SUMMARY_URL/TOKEN, ou
 *    OPENBOT_GRAVI_URL/TOKEN se vazios). Se ele falhar, usa a OpenAI de reserva quando houver chave.
 *  - vazio ou "openai": a OpenAI pela API (OPENAI_API_KEY), como antes.
 * Sem nenhum configurado (ou SUMMARIES_ENABLED=false), o painel explica e não gera.
 */
export function summaryAiConfig(env: NodeJS.ProcessEnv = process.env): SummaryAiConfig | null {
  if (env.SUMMARIES_ENABLED === "false") return null;
  const openai: SummaryOpenAIConfig | null = env.OPENAI_API_KEY
    ? {
        apiKey: env.OPENAI_API_KEY,
        model: env.SUMMARY_MODEL || env.OPENAI_MODEL || undefined,
        baseURL: env.OPENAI_BASE_URL || undefined,
        reasoningEffort: env.OPENAI_REASONING_EFFORT || undefined,
        timeoutMs: 60_000,
      }
    : null;
  if (env.SUMMARY_PROVIDER === "openbot") {
    const url = env.OPENBOT_SUMMARY_URL || env.OPENBOT_GRAVI_URL;
    const token = env.OPENBOT_SUMMARY_TOKEN || env.OPENBOT_GRAVI_TOKEN;
    if (url && token) {
      const timeoutMs = Number(env.OPENBOT_SUMMARY_TIMEOUT_MS) || 90_000;
      return { provider: "openbot", openbot: { url, token, timeoutMs }, openai };
    }
  }
  return openai ? { provider: "openai", openbot: null, openai } : null;
}

/** Nome curto para o painel. */
export function summaryProviderLabel(cfg: SummaryAiConfig) {
  if (cfg.provider === "openai") return "OpenAI";
  return cfg.openai ? "OpenBot (OpenAI de reserva)" : "OpenBot";
}

export interface SummaryAttempt extends SummaryDraft {
  /** Falha do OpenBot quando a OpenAI entrou de reserva (vai para ai_queries.problems). */
  fallbackReason?: string;
}

/**
 * Pede o rascunho ao provedor escolhido. Se o OpenBot cair (rede, HTTP, prazo), tenta a OpenAI de
 * reserva. Resposta do OpenBot fora do formato não troca de provedor: vira rascunho com problema.
 */
export async function draftSummary(
  cfg: SummaryAiConfig,
  input: SummaryInput,
  deps: { fetchImpl?: typeof fetch } = {},
): Promise<SummaryAttempt> {
  if (cfg.provider === "openbot" && cfg.openbot) {
    try {
      return await draftPlainSummaryWebhook({ ...cfg.openbot, fetchImpl: deps.fetchImpl }, input);
    } catch (e) {
      const reason = `OpenBot indisponível: ${e instanceof Error ? e.message.slice(0, 120) : "erro"}`;
      if (!cfg.openai) throw new Error(reason);
      const draft = await draftPlainSummaryOpenAI(
        { ...cfg.openai, fetchImpl: deps.fetchImpl },
        input,
      );
      return { ...draft, fallbackReason: reason };
    }
  }
  if (!cfg.openai) throw new Error("A IA não está configurada.");
  return draftPlainSummaryOpenAI({ ...cfg.openai, fetchImpl: deps.fetchImpl }, input);
}

/** Teto de rascunhos por dia (protege o custo). */
export const SUMMARY_DAILY_LIMIT = Number(process.env.SUMMARY_DAILY_LIMIT) || 100;
