/**
 * Caixa de entrada dos agentes (OpenBot): grava o que chegou pela API, já conferido pelo verificador do
 * pacote @g360/ai, e publica ou encerra depois da revisão humana. Nada aqui chama IA.
 *
 * Situações: pending (aguardando revisão) → published (nota no ar) | resolved (sugestão tratada) |
 * rejected (recusado na revisão). Nota publicada pode ser retirada do ar (withdrawn).
 */
import { slugify } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";

export const SUBMISSION_STATUS = {
  pending: "Aguardando revisão",
  published: "Publicada",
  resolved: "Sugestão tratada",
  rejected: "Recusada",
  withdrawn: "Retirada do ar",
} as const;
export type SubmissionStatus = keyof typeof SUBMISSION_STATUS;

/** Limite de itens aguardando revisão: acima disso a API recusa novos envios até a fila andar. */
export const INBOX_PENDING_LIMIT = 300;

export interface InboxItem {
  externalId: string;
  type: "note" | "suggestion";
  topic: string;
  title: string;
  summary: string;
  sourceUrl: string;
  sourceName: string;
  sourceKind: "official" | "press";
  occurredAt: Date;
  excerpts: string[];
  reference?: { tipo: string; numero?: string; ano?: number } | null;
  suggestion?: string | null;
}

export type ReceiveResult = "recebido" | "atualizado" | "duplicado";

export async function receiveSubmission(
  db: PrismaClient,
  municipalityId: string,
  agent: string,
  item: InboxItem,
): Promise<ReceiveResult> {
  const data = {
    type: item.type,
    topic: item.topic,
    title: item.title,
    summary: item.summary,
    sourceUrl: item.sourceUrl,
    sourceName: item.sourceName,
    sourceKind: item.sourceKind,
    occurredAt: item.occurredAt,
    excerpts: item.excerpts,
    reference: item.reference ?? undefined,
    suggestion: item.suggestion ?? null,
  };
  const existing = await db.agentSubmission.findUnique({
    where: { agent_externalId: { agent, externalId: item.externalId } },
    select: { id: true, status: true },
  });
  if (existing) {
    // Correção do próprio agente enquanto ninguém revisou; depois da revisão, o mesmo id não muda nada.
    if (existing.status !== "pending") return "duplicado";
    await db.agentSubmission.update({ where: { id: existing.id }, data });
    return "atualizado";
  }
  if (item.type === "note") {
    // A mesma matéria/documento enviada por outro agente ou com outro id não vira duas notas.
    const same = await db.agentSubmission.findFirst({
      where: {
        municipalityId,
        type: "note",
        sourceUrl: item.sourceUrl,
        status: { in: ["pending", "published"] },
      },
      select: { id: true },
    });
    if (same) return "duplicado";
  }
  await db.agentSubmission.create({
    data: { municipalityId, agent, externalId: item.externalId, ...data },
  });
  return "recebido";
}

export function noteSlug(title: string, id: string) {
  return `${slugify(title).slice(0, 70).replace(/-+$/, "")}-${id.slice(-6)}`;
}

/**
 * Publica uma nota revisada: cria a notícia (NewsArticle) com o texto aprovado pela pessoa, marcada como
 * escrita com apoio de IA. Título e resumo podem ter sido editados na revisão.
 */
export async function publishNote(
  db: PrismaClient,
  id: string,
  reviewerId: string,
  text: { title: string; summary: string },
) {
  return db.$transaction(async (tx) => {
    const s = await tx.agentSubmission.findUnique({ where: { id } });
    if (!s || s.type !== "note" || s.status !== "pending")
      throw new Error("Nota não encontrada ou já revisada.");
    const article = await tx.newsArticle.create({
      data: {
        municipalityId: s.municipalityId,
        slug: noteSlug(text.title, s.id),
        title: text.title,
        summary: text.summary,
        kind: s.sourceKind === "official" ? "official_document" : "news",
        sourceName: s.sourceName,
        sourceUrl: s.sourceUrl,
        publishedAt: s.occurredAt,
        status: "PUBLISHED",
        aiGenerated: true,
        reviewedBy: reviewerId,
      },
    });
    const now = new Date();
    await tx.agentSubmission.update({
      where: { id },
      data: {
        title: text.title,
        summary: text.summary,
        status: "published",
        reviewedById: reviewerId,
        reviewedAt: now,
        newsArticleId: article.id,
      },
    });
    return { before: { title: s.title, summary: s.summary }, articleId: article.id };
  });
}

/** Encerra um item pendente: sugestão tratada (resolved) ou recusado (rejected), com observação. */
export async function closeSubmission(
  db: PrismaClient,
  id: string,
  reviewerId: string,
  status: "resolved" | "rejected",
  note?: string | null,
) {
  const { count } = await db.agentSubmission.updateMany({
    where: { id, status: "pending", ...(status === "resolved" ? { type: "suggestion" } : {}) },
    data: { status, reviewNote: note || null, reviewedById: reviewerId, reviewedAt: new Date() },
  });
  if (count === 0) throw new Error("Item não encontrado ou já revisado.");
}

/** Tira uma nota do ar (a notícia fica arquivada, não é apagada, para manter o histórico). */
export async function withdrawNote(
  db: PrismaClient,
  id: string,
  reviewerId: string,
  note?: string | null,
) {
  return db.$transaction(async (tx) => {
    const s = await tx.agentSubmission.findUnique({ where: { id } });
    if (!s || s.status !== "published") throw new Error("Nota não está publicada.");
    if (s.newsArticleId)
      await tx.newsArticle.update({ where: { id: s.newsArticleId }, data: { status: "ARCHIVED" } });
    await tx.agentSubmission.update({
      where: { id },
      data: {
        status: "withdrawn",
        reviewNote: note || null,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
    });
  });
}
