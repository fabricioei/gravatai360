import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import {
  askGravi,
  askGraviOpenAI,
  askGraviWebhook,
  OpenAIHttpError,
  type GraviDeps,
  type GraviResult,
} from "@g360/ai";
import { prisma } from "@g360/database";
import type { SearchKind } from "@g360/database/search";
import { filterProcurementIds } from "@g360/database/procurement-filter";
import { MODALITY_LABEL } from "@g360/shared";
import { getMunicipality } from "./data";
import { searchSite } from "./search";

/**
 * Quem escreve as respostas do Gravi:
 *  - "openbot": agente externo por webhook (OPENBOT_GRAVI_URL + OPENBOT_GRAVI_TOKEN);
 *  - "openai": modelo da OpenAI pela API (OPENAI_API_KEY; modelo em OPENAI_MODEL);
 *  - "anthropic": Claude pela API (ANTHROPIC_API_KEY).
 * GRAVI_PROVIDER escolhe; sem ele, usa o OpenBot se configurado, senão a OpenAI, senão a Anthropic.
 * Sem nenhum configurado (ou GRAVI_ENABLED=false), nada é enviado e a página explica que está desligado.
 */
export function graviProvider(): "openbot" | "openai" | "anthropic" | null {
  if (process.env.GRAVI_ENABLED === "false") return null;
  const openbot = Boolean(process.env.OPENBOT_GRAVI_URL && process.env.OPENBOT_GRAVI_TOKEN);
  const openai = Boolean(process.env.OPENAI_API_KEY);
  const anthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  const wanted = process.env.GRAVI_PROVIDER;
  if (wanted === "openbot") return openbot ? "openbot" : null;
  if (wanted === "openai") return openai ? "openai" : null;
  if (wanted === "anthropic") return anthropic ? "anthropic" : null;
  return openbot ? "openbot" : openai ? "openai" : anthropic ? "anthropic" : null;
}

export function graviEnabled() {
  return graviProvider() !== null;
}

export const GRAVI_LIMITS = {
  perUserPerDay: Number(process.env.GRAVI_USER_DAILY_LIMIT) || 10,
  totalPerDay: Number(process.env.GRAVI_DAILY_LIMIT) || 200,
};

const HIDE_DEMO = process.env.NODE_ENV === "production";
const VISIBLE = {
  in: ["VALIDATED", "PUBLISHED", "CORRECTED"] as ("VALIDATED" | "PUBLISHED" | "CORRECTED")[],
};
const notDemo = HIDE_DEMO ? { origin: { not: "DEMO" as const } } : {};

const money = (v: { toString(): string } | null | undefined) => (v == null ? null : v.toString());
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export function graviDeps(municipalityId: string, titles: Map<string, string>): GraviDeps {
  const deps: GraviDeps = {
    async search(query, kinds) {
      const hits = await searchSite(municipalityId, query, {
        limit: 12,
        kinds: kinds as SearchKind[] | undefined,
      });
      return hits.map((h) => {
        titles.set(h.url, h.title);
        return { kind: h.kind, title: h.title, snippet: h.snippet, url: h.url, date: day(h.date) };
      });
    },
    async procurement(id) {
      const p = await prisma.procurement.findFirst({
        where: { id, municipalityId, editorial: VISIBLE, ...notDemo },
        include: {
          contracts: {
            where: { editorial: VISIBLE },
            select: { id: true, number: true, value: true },
          },
        },
      });
      if (!p) return null;
      const url = `/licitacoes/${p.id}`;
      titles.set(url, p.processNumber ?? "Licitação");
      return {
        url,
        fonte_oficial: p.sourceUrl,
        processo: p.processNumber,
        modalidade: MODALITY_LABEL[p.modality],
        objeto: p.object,
        orgao: p.agency,
        valor_estimado: money(p.estimatedValue),
        valor_homologado: money(p.awardedValue),
        situacao: p.status,
        publicada_em: day(p.publishedAt),
        contratos: p.contracts.map((c) => ({
          url: `/contratos/${c.id}`,
          numero: c.number,
          valor: money(c.value),
        })),
      };
    },
    async contract(id) {
      const c = await prisma.contract.findFirst({
        where: { id, municipalityId, editorial: VISIBLE, ...notDemo },
        include: {
          supplier: { select: { id: true, name: true } },
          amendments: true,
        },
      });
      if (!c) return null;
      const url = `/contratos/${c.id}`;
      titles.set(url, `Contrato ${c.number}`);
      return {
        url,
        fonte_oficial: c.sourceUrl,
        numero: c.number,
        objeto: c.object,
        orgao: c.agency,
        valor: money(c.value),
        assinado_em: day(c.signedAt),
        vigencia: { inicio: day(c.startsAt), fim: day(c.endsAt) },
        fornecedor: c.supplier
          ? { nome: c.supplier.name, url: `/fornecedores/${c.supplier.id}` }
          : null,
        licitacao: c.procurementId ? `/licitacoes/${c.procurementId}` : null,
        aditivos: c.amendments.length,
      };
    },
    async filter(f) {
      const { total, ids } = await filterProcurementIds(prisma, municipalityId, {
        ...f,
        limit: 15,
        hideDemo: HIDE_DEMO,
      });
      const itens = await Promise.all(
        ids.map((id) => (f.kind === "contract" ? deps.contract(id) : deps.procurement(id))),
      );
      return { total, itens: itens.filter((i) => i !== null) };
    },
  };
  return deps;
}

export type GraviOutcome =
  | (GraviResult & { titles: Record<string, string> })
  | { status: "disabled" | "limited" | "error"; message: string };

/** Pergunta ao Gravi com limites por pessoa e por dia, e registra tudo em ai_queries. */
export async function runGravi(userId: string, question: string): Promise<GraviOutcome> {
  const provider = graviProvider();
  if (!provider) return { status: "disabled", message: "O Gravi está desligado neste servidor." };
  const since = new Date(Date.now() - 86_400_000);
  const [mine, total] = await Promise.all([
    prisma.aiQuery.count({
      where: { userId, createdAt: { gte: since }, status: { not: "limited" } },
    }),
    prisma.aiQuery.count({ where: { createdAt: { gte: since }, status: { not: "limited" } } }),
  ]);
  if (mine >= GRAVI_LIMITS.perUserPerDay || total >= GRAVI_LIMITS.totalPerDay) {
    await prisma.aiQuery.create({ data: { userId, question, status: "limited" } });
    return {
      status: "limited",
      message:
        mine >= GRAVI_LIMITS.perUserPerDay
          ? `Você já fez ${GRAVI_LIMITS.perUserPerDay} perguntas nas últimas 24 horas. Tente mais tarde ou use a busca.`
          : "O Gravi atingiu o limite de perguntas de hoje. Tente amanhã ou use a busca.",
    };
  }
  const m = await getMunicipality();
  if (!m) return { status: "error", message: "Município não configurado." };
  const titles = new Map<string, string>();
  const started = Date.now();
  try {
    const deps = graviDeps(m.id, titles);
    const r =
      provider === "openbot"
        ? await askGraviWebhook(
            {
              url: process.env.OPENBOT_GRAVI_URL!,
              token: process.env.OPENBOT_GRAVI_TOKEN!,
              timeoutMs: 60_000,
            },
            question,
            deps,
          )
        : provider === "openai"
          ? await askGraviOpenAI(
              {
                apiKey: process.env.OPENAI_API_KEY!,
                model: process.env.OPENAI_MODEL || undefined,
                baseURL: process.env.OPENAI_BASE_URL || undefined,
                reasoningEffort: process.env.OPENAI_REASONING_EFFORT || undefined,
                timeoutMs: Number(process.env.GRAVI_TIMEOUT_MS) || 90_000,
              },
              question,
              deps,
            )
          : await askGravi(new Anthropic({ timeout: 120_000, maxRetries: 1 }), question, deps, {
              model: process.env.GRAVI_MODEL || undefined,
              effort:
                (process.env.GRAVI_EFFORT as "low" | "medium" | "high" | undefined) || undefined,
            });
    if (provider === "openbot") r.model = "openbot";
    await prisma.aiQuery.create({
      data: {
        userId,
        question,
        status: r.status,
        answer: r.answer,
        sources: r.sources,
        period: r.period,
        problems: r.problems,
        model: r.model,
        inputTokens: r.usage.inputTokens,
        outputTokens: r.usage.outputTokens,
        cacheReadTokens: r.usage.cacheReadTokens,
        durationMs: Date.now() - started,
      },
    });
    return { ...r, titles: Object.fromEntries(titles) };
  } catch (e) {
    const detail =
      e instanceof OpenAIHttpError
        ? e.status === 401
          ? "chave da API OpenAI inválida"
          : e.status === 429
            ? "limite ou saldo da API OpenAI"
            : `erro ${e.status} da API OpenAI`
        : e instanceof Anthropic.RateLimitError
          ? "limite da API"
          : e instanceof Anthropic.AuthenticationError
            ? "chave da API inválida"
            : e instanceof Anthropic.APIError
              ? `erro ${e.status ?? "?"} da API`
              : provider === "openbot"
                ? `OpenBot indisponível: ${e instanceof Error ? e.message.slice(0, 120) : "erro"}`
                : "falha inesperada";
    await prisma.aiQuery.create({
      data: {
        userId,
        question,
        status: "error",
        problems: [detail],
        durationMs: Date.now() - started,
      },
    });
    console.error("[gravi]", detail);
    return {
      status: "error",
      message: "O Gravi não conseguiu responder agora. Tente de novo em instantes.",
    };
  }
}
