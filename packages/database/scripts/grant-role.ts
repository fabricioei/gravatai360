/**
 * Concede um papel a um usuário existente (uso operacional no VPS, registrado na auditoria).
 * Uso: pnpm --filter @g360/database grant-role -- <email> <PAPEL>
 * Ex.: pnpm --filter @g360/database grant-role -- voce@exemplo.com SUPERADMIN
 */
import "dotenv/config";
import { ROLES, isRole } from "@g360/shared";
import { createPrismaClient } from "../src/client";

const [email, role] = process.argv.slice(2).filter((a) => a !== "--");
if (!email || !role || !isRole(role)) {
  console.error(`Uso: grant-role <email> <${ROLES.join("|")}>`);
  process.exit(1);
}
const prisma = createPrismaClient();
const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
if (!user) {
  console.error("Usuário não encontrado. Crie a conta pelo site primeiro.");
  process.exit(1);
}
await prisma.userRole.upsert({
  where: { userId_roleKey: { userId: user.id, roleKey: role } },
  update: {},
  create: { userId: user.id, roleKey: role, grantedBy: "cli" },
});
await prisma.auditLog.create({
  data: { action: "user.role.grant.cli", entityType: "user", entityId: user.id, after: { role } },
});
console.warn(`Papel ${role} concedido a ${email}. O acesso ao painel exigirá MFA.`);
await prisma.$disconnect();
