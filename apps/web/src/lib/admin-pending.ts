import { prisma } from "@g360/database";

/** Pendências que pedem uma pessoa da equipe (contagens só; cada página confere a própria permissão). */
export async function adminPending() {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const [
    summaries,
    openbot,
    projects,
    reps,
    laws,
    decrees,
    corrections,
    moderation,
    runsFailed,
    rescueMessages,
    rescueSigMessages,
    rescueSuggestions,
    rescueUpdates,
  ] = await Promise.all([
    prisma.plainSummary.count({ where: { status: "AWAITING_REVIEW" } }),
    prisma.agentSubmission.count({ where: { status: "pending" } }),
    prisma.legislativeProject.count({ where: { status: "AWAITING_REVIEW" } }),
    prisma.representative.count({ where: { status: "AWAITING_REVIEW" } }),
    prisma.law.count({ where: { status: "AWAITING_REVIEW" } }),
    prisma.decree.count({ where: { status: "AWAITING_REVIEW" } }),
    prisma.correctionRequest.count({ where: { status: "PENDING" } }),
    prisma.moderationItem.count({ where: { status: "PENDING" } }),
    prisma.collectionRun.count({ where: { status: "FAILED", createdAt: { gte: dayAgo } } }),
    prisma.rescueMessage.count({ where: { moderation: "PENDING" } }),
    prisma.rescueSignature.count({
      where: { confirmedAt: { not: null }, messageModeration: "PENDING", message: { not: null } },
    }),
    prisma.rescueSuggestion.count({ where: { moderation: "PENDING" } }),
    prisma.rescueUpdate.count({ where: { status: "PENDING" } }),
  ]);
  return {
    summaries,
    openbot,
    projects,
    reps,
    laws: laws + decrees,
    corrections,
    moderation,
    runsFailed,
    rescue: rescueMessages + rescueSigMessages + rescueSuggestions + rescueUpdates,
  };
}
export type AdminPending = Awaited<ReturnType<typeof adminPending>>;
