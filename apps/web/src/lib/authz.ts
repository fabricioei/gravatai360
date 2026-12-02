import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@g360/database";
import { hasPermission, requiresMfa, type Permission } from "@g360/shared";
import { getAuth } from "./auth";
import { recordSecurityEvent } from "./audit";

export const getSession = cache(async () => {
  const h = await headers(); // lido antes: marca a rota como dinâmica
  return getAuth().api.getSession({ headers: h });
});

export const getUserRoles = cache(async (userId: string): Promise<string[]> => {
  const rows = await prisma.userRole.findMany({ where: { userId }, select: { roleKey: true } });
  return rows.map((r) => r.roleKey);
});

export async function getViewer() {
  const session = await getSession();
  if (!session) return null;
  const roles = await getUserRoles(session.user.id);
  return { user: session.user, session: session.session, roles };
}

/**
 * Exige login e permissão. Para papéis administrativos, exige MFA ativo;
 * sem MFA o usuário é levado à configuração de segurança.
 */
export async function requirePermission(permission: Permission, returnTo = "/admin") {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  if (!hasPermission(viewer.roles, permission)) {
    await recordSecurityEvent("permission_denied", viewer.user.id, { permission, returnTo });
    redirect("/acesso-negado");
  }
  if (requiresMfa(viewer.roles) && !viewer.user.twoFactorEnabled) {
    redirect(`/perfil/seguranca?mfa=obrigatorio&retorno=${encodeURIComponent(returnTo)}`);
  }
  return viewer;
}

export async function requireUser(returnTo = "/perfil") {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  return viewer;
}

export { safeReturnTo } from "./safe-return";
