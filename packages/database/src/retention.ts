/**
 * Prazos de guarda de dados pessoais (publicados em /privacidade). Rodado pelo agente de infraestrutura.
 * A auditoria (audit_logs) não entra aqui: é só de inserção e guarda quem mudou o quê no conteúdo público.
 */
import { RETENTION_DAYS } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";

export interface RetentionReport {
  aiQueries: number;
  securityEvents: number;
  readNotifications: number;
  expiredSessions: number;
  expiredVerifications: number;
  /** Assinaturas do resgate voluntário nunca confirmadas (guardam e-mail): apagadas 7 dias após vencer. */
  unconfirmedRescueSignatures: number;
}

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

export async function purgeExpiredPersonalData(
  prisma: PrismaClient,
  now = new Date(),
): Promise<RetentionReport> {
  const [ai, sec, notif, sessions, verifications, rescue] = await Promise.all([
    prisma.aiQuery.deleteMany({
      where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.aiQueries) } },
    }),
    prisma.securityEvent.deleteMany({
      where: { createdAt: { lt: daysAgo(now, RETENTION_DAYS.securityEvents) } },
    }),
    prisma.notification.deleteMany({
      where: { readAt: { lt: daysAgo(now, RETENTION_DAYS.readNotifications) } },
    }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.rescueSignature.deleteMany({
      where: { confirmedAt: null, confirmExpiresAt: { lt: daysAgo(now, 7) } },
    }),
  ]);
  return {
    aiQueries: ai.count,
    securityEvents: sec.count,
    readNotifications: notif.count,
    expiredSessions: sessions.count,
    expiredVerifications: verifications.count,
    unconfirmedRescueSignatures: rescue.count,
  };
}
