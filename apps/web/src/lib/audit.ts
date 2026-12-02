import "server-only";
import { createHash } from "node:crypto";
import { prisma, type Prisma } from "@g360/database";

/** IP nunca é gravado em claro: apenas hash com segredo (minimização LGPD). */
export function hashIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  return createHash("sha256")
    .update(`${process.env.BETTER_AUTH_SECRET ?? ""}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

export async function recordAudit(input: {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ip?: string | null;
}) {
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      before: input.before,
      after: input.after,
      ipHash: hashIp(input.ip),
    },
  });
}

export async function recordSecurityEvent(
  kind: string,
  userId: string | null,
  detail?: Prisma.InputJsonValue,
  ip?: string | null,
) {
  try {
    await prisma.securityEvent.create({ data: { kind, userId, detail, ipHash: hashIp(ip) } });
  } catch (e) {
    console.error("Falha ao registrar evento de segurança", e);
  }
}
