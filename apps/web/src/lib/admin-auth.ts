import "server-only";
import { headers } from "next/headers";
import { hasPermission, type Permission } from "@g360/shared";
import { getViewer } from "./authz";
import { recordSecurityEvent } from "./audit";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
}

/** Toda ação administrativa revalida sessão, permissões e MFA no servidor. */
export async function authorizeAction(...permissions: Permission[]) {
  const viewer = await getViewer();
  if (
    !viewer ||
    !permissions.every((p) => hasPermission(viewer.roles, p)) ||
    !viewer.user.twoFactorEnabled
  ) {
    await recordSecurityEvent(
      "admin_action_denied",
      viewer?.user.id ?? null,
      { permissions },
      await clientIp(),
    );
    throw new Error("Não autorizado.");
  }
  return viewer;
}
