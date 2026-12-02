/**
 * Controle de acesso baseado em papéis (RBAC).
 * Fonte única de verdade para papéis e permissões, usada pela web, pelo worker e pelos testes.
 */
export const ROLES = [
  "SUPERADMIN",
  "ADMIN",
  "EDITOR",
  "MODERATOR",
  "ANALYST",
  "REPRESENTATIVE",
  "CITIZEN",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPERADMIN: "Superadministrador",
  ADMIN: "Administrador",
  EDITOR: "Editor",
  MODERATOR: "Moderador",
  ANALYST: "Analista",
  REPRESENTATIVE: "Representante verificado",
  CITIZEN: "Cidadão",
};

export const PERMISSIONS = [
  "admin.access",
  "users.read",
  "users.manage",
  "roles.manage",
  "representatives.manage",
  "sources.read",
  "sources.manage",
  "agents.read",
  "agents.operate",
  "content.edit",
  "content.publish",
  "moderation.review",
  "corrections.review",
  "audit.read",
  "settings.manage",
  "security.read",
  "representative.respond",
  "representative.update_contacts",
  "citizen.participate",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const CITIZEN: Permission[] = ["citizen.participate"];
const REPRESENTATIVE: Permission[] = [
  ...CITIZEN,
  "representative.respond",
  "representative.update_contacts",
];
const ANALYST: Permission[] = [
  ...CITIZEN,
  "admin.access",
  "sources.read",
  "agents.read",
  "audit.read",
];
const MODERATOR: Permission[] = [
  ...CITIZEN,
  "admin.access",
  "moderation.review",
  "corrections.review",
];
const EDITOR: Permission[] = [
  ...ANALYST,
  "content.edit",
  "content.publish",
  "corrections.review",
  "moderation.review",
];
const ADMIN: Permission[] = [
  ...EDITOR,
  "users.read",
  "users.manage",
  "roles.manage", // limitado por canGrantRole: ADMIN não concede ADMIN/SUPERADMIN
  "representatives.manage",
  "sources.manage",
  "agents.operate",
  "settings.manage",
  "security.read",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  SUPERADMIN: new Set(PERMISSIONS),
  ADMIN: new Set(ADMIN),
  EDITOR: new Set(EDITOR),
  MODERATOR: new Set(MODERATOR),
  ANALYST: new Set(ANALYST),
  REPRESENTATIVE: new Set(REPRESENTATIVE),
  CITIZEN: new Set(CITIZEN),
};

/** Papéis que exigem MFA (TOTP ou passkey) para acessar o painel. */
export const MFA_REQUIRED_ROLES: ReadonlySet<Role> = new Set([
  "SUPERADMIN",
  "ADMIN",
  "EDITOR",
  "MODERATOR",
  "ANALYST",
]);

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasPermission(
  roles: readonly string[] | undefined | null,
  permission: Permission,
): boolean {
  if (!roles) return false;
  return roles.some((r) => isRole(r) && ROLE_PERMISSIONS[r].has(permission));
}

export function requiresMfa(roles: readonly string[] | undefined | null): boolean {
  if (!roles) return false;
  return roles.some((r) => isRole(r) && MFA_REQUIRED_ROLES.has(r));
}

/** Apenas SUPERADMIN pode conceder SUPERADMIN/ADMIN; ADMIN concede papéis operacionais. */
export function canGrantRole(actorRoles: readonly string[], target: Role): boolean {
  if (actorRoles.includes("SUPERADMIN")) return true;
  if (actorRoles.includes("ADMIN")) return !["SUPERADMIN", "ADMIN"].includes(target);
  return false;
}
