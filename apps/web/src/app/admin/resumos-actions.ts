"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OpenAIHttpError, verifyImpact, verifySummary } from "@g360/ai";
import { prisma } from "@g360/database";
import {
  SUMMARY_KINDS,
  summaryCandidates,
  summarySource,
  type SummaryKind,
} from "@g360/database/plain-summary";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { getMunicipality } from "@/lib/data";
import { draftSummary, summaryAiConfig, SUMMARY_DAILY_LIMIT } from "@/lib/summaries";

const HIDE_DEMO = process.env.NODE_ENV === "production";
const kindSchema = z.enum(Object.keys(SUMMARY_KINDS) as [SummaryKind, ...SummaryKind[]]);

function refresh(kind?: SummaryKind, entityId?: string) {
  revalidatePath("/admin/resumos");
  if (kind && entityId) {
    const base = {
      bill: "/projetos-de-lei",
      billImpact: "/projetos-de-lei",
      procurement: "/licitacoes",
      contract: "/contratos",
    }[kind];
    revalidatePath(`${base}/${entityId}`);
  }
}

const generateSchema = z.object({
  kind: kindSchema,
  entityId: z.string().min(1).max(64).optional(),
});

/**
 * Pede à IA rascunhos de resumo (um registro, ou os 5 próximos sem resumo). O rascunho fica aguardando
 * revisão: nada vai ao site aqui. Cada chamada é registrada em ai_queries para o painel de uso.
 */
export async function generateSummaries(fd: FormData) {
  const viewer = await authorizeAction("content.edit");
  const cfg = summaryAiConfig();
  if (!cfg) throw new Error("A IA não está configurada (OPENAI_API_KEY ou OpenBot).");
  const { kind, entityId } = generateSchema.parse({
    kind: fd.get("kind"),
    entityId: fd.get("entityId") || undefined,
  });
  const m = await getMunicipality();
  if (!m) throw new Error("Município não cadastrado.");
  const since = new Date(Date.now() - 86_400_000);
  const used = await prisma.aiQuery.count({
    where: { status: { startsWith: "summary" }, createdAt: { gte: since } },
  });
  const ids = entityId
    ? [entityId]
    : await summaryCandidates(prisma, m.id, kind, { limit: 5, hideDemo: HIDE_DEMO });
  const room = Math.max(SUMMARY_DAILY_LIMIT - used, 0);
  if (room === 0) throw new Error(`Limite diário de ${SUMMARY_DAILY_LIMIT} rascunhos atingido.`);
  for (const id of ids.slice(0, room)) {
    const src = await summarySource(prisma, kind, id, { hideDemo: HIDE_DEMO });
    if (!src || src.municipalityId !== m.id) continue;
    const started = Date.now();
    let status = "summary_draft";
    try {
      const draft = await draftSummary(cfg, {
        kind: kind === "billImpact" ? SUMMARY_KINDS.bill : SUMMARY_KINDS[kind],
        title: src.title,
        sourceText: src.text,
        mode: kind === "billImpact" ? "impact" : "summary",
      });
      if (draft.problems.length) status = "summary_flagged";
      const data = {
        municipalityId: m.id,
        text: draft.text,
        sourceText: src.text,
        sourceHash: src.hash,
        model: draft.model,
        problems: draft.problems,
        status: "AWAITING_REVIEW" as const,
        generatedAt: new Date(),
        reviewedById: null,
        reviewedAt: null,
        publishedAt: null,
      };
      await prisma.plainSummary.upsert({
        where: { kind_entityId: { kind, entityId: id } },
        update: data,
        create: { kind, entityId: id, ...data },
      });
      await prisma.aiQuery.create({
        data: {
          userId: viewer.user.id,
          question: `Resumo: ${src.title}`,
          status,
          problems: draft.fallbackReason
            ? [draft.fallbackReason, ...draft.problems]
            : draft.problems,
          model: draft.model,
          inputTokens: draft.usage.inputTokens,
          outputTokens: draft.usage.outputTokens,
          durationMs: Date.now() - started,
        },
      });
    } catch (e) {
      await prisma.aiQuery.create({
        data: {
          userId: viewer.user.id,
          question: `Resumo: ${src.title}`,
          status: "summary_error",
          problems: [
            e instanceof OpenAIHttpError
              ? e.message
              : e instanceof Error && e.message.startsWith("OpenBot")
                ? e.message
                : "Falha ao chamar a IA.",
          ],
          durationMs: Date.now() - started,
        },
      });
    }
  }
  await recordAudit({
    actorId: viewer.user.id,
    action: "summary.generate",
    entityType: "plain_summary",
    entityId: entityId ?? null,
    after: { kind, count: Math.min(ids.length, room) },
    ip: await clientIp(),
  });
  refresh();
}

const reviewSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().max(2000),
  decision: z.enum(["save", "publish", "discard"]),
});

/** Revisão humana: salvar a edição, publicar (só sem problemas e com o texto oficial atual) ou descartar. */
export async function reviewSummary(fd: FormData) {
  const { id, text, decision } = reviewSchema.parse(Object.fromEntries(fd));
  const viewer =
    decision === "publish"
      ? await authorizeAction("content.edit", "content.publish")
      : await authorizeAction("content.edit");
  const s = await prisma.plainSummary.findUnique({ where: { id } });
  if (!s || s.status !== "AWAITING_REVIEW") throw new Error("Resumo já revisado ou inexistente.");
  const kind = kindSchema.parse(s.kind);
  const problems = (kind === "billImpact" ? verifyImpact : verifySummary)(text, s.sourceText);
  if (decision === "publish") {
    if (problems.length) throw new Error(`Corrija antes de publicar: ${problems.join(" ")}`);
    const src = await summarySource(prisma, kind, s.entityId, { hideDemo: HIDE_DEMO });
    if (!src || src.hash !== s.sourceHash)
      throw new Error("O texto oficial mudou desde o rascunho. Gere um rascunho novo.");
  }
  const now = new Date();
  const updated = await prisma.plainSummary.update({
    where: { id },
    data:
      decision === "discard"
        ? { status: "ARCHIVED", reviewedById: viewer.user.id, reviewedAt: now }
        : decision === "publish"
          ? {
              text,
              problems,
              status: "PUBLISHED",
              reviewedById: viewer.user.id,
              reviewedAt: now,
              publishedAt: now,
            }
          : { text, problems },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: `summary.${decision}`,
    entityType: "plain_summary",
    entityId: id,
    before: { text: s.text, status: s.status },
    after: { text: updated.text, status: updated.status },
    ip: await clientIp(),
  });
  refresh(kind, s.entityId);
}

/** Retira do site um resumo publicado (fica arquivado, com histórico na auditoria). */
export async function unpublishSummary(fd: FormData) {
  const viewer = await authorizeAction("content.publish");
  const id = z.string().min(1).max(64).parse(fd.get("id"));
  const s = await prisma.plainSummary.findUnique({ where: { id } });
  if (!s || s.status !== "PUBLISHED") throw new Error("Resumo não está publicado.");
  await prisma.plainSummary.update({ where: { id }, data: { status: "ARCHIVED" } });
  await recordAudit({
    actorId: viewer.user.id,
    action: "summary.unpublish",
    entityType: "plain_summary",
    entityId: id,
    before: { status: "PUBLISHED" },
    after: { status: "ARCHIVED" },
    ip: await clientIp(),
  });
  refresh(kindSchema.parse(s.kind), s.entityId);
}

/**
 * Publica de uma vez os rascunhos que a pessoa já leu e que passam no verificador (sem problemas e com o
 * texto oficial atual). Os que têm problema ou cujo texto oficial mudou ficam esperando revisão individual.
 */
export async function publishReadySummaries(fd: FormData) {
  const viewer = await authorizeAction("content.edit", "content.publish");
  if (fd.get("confirm") !== "on")
    throw new Error("Marque que você leu os rascunhos antes de publicar em lote.");
  const m = await getMunicipality();
  if (!m) throw new Error("Município não cadastrado.");
  const drafts = await prisma.plainSummary.findMany({
    where: { municipalityId: m.id, status: "AWAITING_REVIEW" },
    orderBy: { generatedAt: "asc" },
    take: 30,
  });
  const published: string[] = [];
  for (const s of drafts) {
    const kind = kindSchema.safeParse(s.kind);
    if (!kind.success) continue;
    const problems = (kind.data === "billImpact" ? verifyImpact : verifySummary)(
      s.text,
      s.sourceText,
    );
    if (problems.length) continue;
    const src = await summarySource(prisma, kind.data, s.entityId, { hideDemo: HIDE_DEMO });
    if (!src || src.hash !== s.sourceHash) continue;
    const now = new Date();
    await prisma.plainSummary.update({
      where: { id: s.id },
      data: {
        problems,
        status: "PUBLISHED",
        reviewedById: viewer.user.id,
        reviewedAt: now,
        publishedAt: now,
      },
    });
    published.push(s.id);
    refresh(kind.data, s.entityId);
  }
  await recordAudit({
    actorId: viewer.user.id,
    action: "summary.publish_batch",
    entityType: "plain_summary",
    entityId: null,
    after: { count: published.length, ids: published },
    ip: await clientIp(),
  });
  refresh();
}
