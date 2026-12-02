"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import { canGrantRole, ROLES, type Permission } from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";

/** Toda ação administrativa revalida sessão, permissão e MFA no servidor. */
const authorize = (permission: Permission) => authorizeAction(permission);

const roleSchema = z.object({ userId: z.string().min(1), role: z.enum(ROLES) });

export async function grantRole(fd: FormData) {
  const viewer = await authorize("roles.manage");
  const { userId, role } = roleSchema.parse(Object.fromEntries(fd));
  if (!canGrantRole(viewer.roles, role)) throw new Error("Você não pode conceder este papel.");
  await prisma.userRole.upsert({
    where: { userId_roleKey: { userId, roleKey: role } },
    update: {},
    create: { userId, roleKey: role, grantedBy: viewer.user.id },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "user.role.grant",
    entityType: "user",
    entityId: userId,
    after: { role },
    ip: await clientIp(),
  });
  revalidatePath("/admin/usuarios");
}

export async function revokeRole(fd: FormData) {
  const viewer = await authorize("roles.manage");
  const { userId, role } = roleSchema.parse(Object.fromEntries(fd));
  if (!canGrantRole(viewer.roles, role)) throw new Error("Você não pode remover este papel.");
  if (userId === viewer.user.id && (role === "SUPERADMIN" || role === "ADMIN"))
    throw new Error("Você não pode remover o próprio papel administrativo.");
  if (role === "SUPERADMIN") {
    const remaining = await prisma.userRole.count({
      where: { roleKey: "SUPERADMIN", userId: { not: userId } },
    });
    if (remaining === 0) throw new Error("É preciso manter ao menos um superadministrador.");
  }
  await prisma.userRole.deleteMany({ where: { userId, roleKey: role } });
  await recordAudit({
    actorId: viewer.user.id,
    action: "user.role.revoke",
    entityType: "user",
    entityId: userId,
    before: { role },
    ip: await clientIp(),
  });
  revalidatePath("/admin/usuarios");
}

const jobSchema = z.object({ jobId: z.string().min(1), paused: z.enum(["true", "false"]) });

export async function setJobPaused(fd: FormData) {
  const viewer = await authorize("agents.operate");
  const { jobId, paused } = jobSchema.parse(Object.fromEntries(fd));
  const before = await prisma.collectionJob.findUniqueOrThrow({
    where: { id: jobId },
    select: { paused: true },
  });
  await prisma.collectionJob.update({ where: { id: jobId }, data: { paused: paused === "true" } });
  await recordAudit({
    actorId: viewer.user.id,
    action: paused === "true" ? "agent.pause" : "agent.resume",
    entityType: "collection_job",
    entityId: jobId,
    before,
    after: { paused: paused === "true" },
    ip: await clientIp(),
  });
  revalidatePath("/admin/agentes");
}

const enableSchema = z.object({ jobId: z.string().min(1), enabled: z.enum(["true", "false"]) });

/** Liga ou desliga o agendamento de uma tarefa de coleta (auditado). */
export async function setJobEnabled(fd: FormData) {
  const viewer = await authorize("agents.operate");
  const { jobId, enabled } = enableSchema.parse(Object.fromEntries(fd));
  const before = await prisma.collectionJob.findUniqueOrThrow({
    where: { id: jobId },
    select: { enabled: true },
  });
  await prisma.collectionJob.update({
    where: { id: jobId },
    data: { enabled: enabled === "true" },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: enabled === "true" ? "agent.enable" : "agent.disable",
    entityType: "collection_job",
    entityId: jobId,
    before,
    after: { enabled: enabled === "true" },
    ip: await clientIp(),
  });
  revalidatePath("/admin/agentes");
}
