import "server-only";
import { prisma } from "@g360/database";

/**
 * Avisos no site (canal IN_APP). Idempotente por (usuário, canal, dedupeKey):
 * o mesmo evento nunca gera aviso duplicado. Outros canais (e-mail, push, WhatsApp) dependem de
 * credenciais e de autorização do mantenedor e não são enviados daqui.
 */
export async function notifyUsers(
  userIds: string[],
  n: { title: string; body: string; url?: string; dedupeKey: string },
) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return 0;
  const r = await prisma.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      channel: "IN_APP" as const,
      title: n.title.slice(0, 160),
      body: n.body.slice(0, 500),
      url: n.url ?? null,
      dedupeKey: n.dedupeKey,
    })),
    skipDuplicates: true,
  });
  return r.count;
}

/** Seguidores de um item (respeita quem desligou os avisos). */
export async function followersOf(
  targetType: "REPRESENTATIVE" | "BILL" | "IDEA" | "QUESTION",
  targetId: string,
) {
  const rows = await prisma.follow.findMany({
    where: { targetType, targetId, frequency: { not: "OFF" } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

export async function unreadCount(userId: string) {
  return prisma.notification.count({ where: { userId, channel: "IN_APP", readAt: null } });
}
