import "server-only";
import { prisma } from "@g360/database";
import { OPINION_TOPICS, type CommentTarget } from "@g360/shared";

/**
 * Comentários publicados de um alvo, mais os pendentes do próprio autor
 * (ele vê o que enviou, com o aviso "aguardando moderação"; ninguém mais vê).
 */
export async function listComments(targetType: CommentTarget, targetId: string, viewerId?: string) {
  return prisma.comment.findMany({
    where: {
      targetType,
      targetId,
      deletedAt: null,
      OR: [
        { moderation: "APPROVED" },
        ...(viewerId ? [{ userId: viewerId, moderation: "PENDING" as const }] : []),
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: { user: { select: { name: true } } },
  });
}

export const MURAL_PAGE_SIZE = 24;

/** Mural "O que você acha": opiniões aprovadas, mais recentes primeiro. */
export async function listOpinions(f: { topic?: string; page?: number; take?: number }) {
  const take = f.take ?? MURAL_PAGE_SIZE;
  const page = Math.max(1, f.page ?? 1);
  const where = {
    targetType: "topic",
    deletedAt: null,
    moderation: "APPROVED" as const,
    ...(f.topic ? { targetId: f.topic } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
      include: { user: { select: { name: true } } },
    }),
    prisma.comment.count({ where }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / take)) };
}

/** Quantas opiniões publicadas há em cada tema (para os filtros do mural). */
export async function opinionCounts() {
  const rows = await prisma.comment.groupBy({
    by: ["targetId"],
    where: { targetType: "topic", deletedAt: null, moderation: "APPROVED" },
    _count: { _all: true },
  });
  const map = new Map(rows.map((r) => [r.targetId, r._count._all]));
  return OPINION_TOPICS.map((t) => ({ ...t, count: map.get(t.slug) ?? 0 }));
}
