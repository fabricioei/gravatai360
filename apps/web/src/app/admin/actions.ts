"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@g360/database";
import { canGrantRole, hasPermission, ROLES } from "@g360/shared";
import { getViewer } from "@/lib/authz";
import { recordAudit, recordSecurityEvent } from "@/lib/audit";

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
}

/** Toda ação administrativa revalida sessão, permissão e MFA no servidor. */
async function authorize(permission: Parameters<typeof hasPermission>[1]) {
  const viewer = await getViewer();
  if (!viewer || !hasPermission(viewer.roles, permission) || !viewer.user.twoFactorEnabled) {
    await recordSecurityEvent(
      "admin_action_denied",
      viewer?.user.id ?? null,
      { permission },
      await clientIp(),
    );
    throw new Error("Não autorizado.");
  }
  return viewer;
}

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
