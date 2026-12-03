"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import { prisma } from "@g360/database";
import { LastSuperadminError, deleteUserAccount } from "@g360/database/account";
import { DELETE_ACCOUNT_CONFIRMATION } from "@g360/shared";
import { clientIp } from "@/lib/admin-auth";
import { recordAudit, recordSecurityEvent } from "@/lib/audit";
import { getViewer } from "@/lib/authz";
import { storage } from "@/lib/storage";

export interface DeleteAccountState {
  ok: boolean;
  message?: string;
}

/** Sem senha (entrou com Google/Apple), a sessão precisa ser recente: prova de que é a própria pessoa. */
const RECENT_LOGIN_MS = 15 * 60_000;
const MAX_FAILURES_PER_HOUR = 5;
const BAD_PASSWORD = "account_delete_bad_password";

const schema = z.object({
  confirmacao: z.string().trim(),
  senha: z.string().max(128).optional().default(""),
});

export async function deleteAccount(
  _prev: DeleteAccountState,
  fd: FormData,
): Promise<DeleteAccountState> {
  const viewer = await getViewer();
  if (!viewer) redirect("/entrar?retorno=/perfil/dados");
  const userId = viewer.user.id;
  const ip = await clientIp();
  const { confirmacao, senha } = schema.parse(Object.fromEntries(fd));

  if (confirmacao.toUpperCase() !== DELETE_ACCOUNT_CONFIRMATION) {
    return { ok: false, message: `Digite ${DELETE_ACCOUNT_CONFIRMATION} para confirmar.` };
  }

  const failures = await prisma.securityEvent.count({
    where: { kind: BAD_PASSWORD, userId, createdAt: { gt: new Date(Date.now() - 3_600_000) } },
  });
  if (failures >= MAX_FAILURES_PER_HOUR) {
    return { ok: false, message: "Muitas tentativas. Espere uma hora e tente de novo." };
  }

  const credential = await prisma.account.findFirst({
    where: { userId, providerId: "credential", password: { not: null } },
    select: { password: true },
  });
  if (credential?.password) {
    const valid = senha
      ? await verifyPassword({ hash: credential.password, password: senha })
      : false;
    if (!valid) {
      await recordSecurityEvent(BAD_PASSWORD, userId, undefined, ip);
      return { ok: false, message: "Senha incorreta." };
    }
  } else if (Date.now() - new Date(viewer.session.createdAt).getTime() > RECENT_LOGIN_MS) {
    return {
      ok: false,
      message:
        "Por segurança, saia e entre de novo na sua conta e repita a exclusão em até 15 minutos.",
    };
  }

  let result;
  try {
    result = await deleteUserAccount(prisma, userId);
  } catch (e) {
    if (e instanceof LastSuperadminError) return { ok: false, message: e.message };
    throw e;
  }
  // Fotos de problemas que nunca foram publicados: apagadas do armazenamento.
  await Promise.all(
    result.photoKeys.map((key) =>
      storage()
        .remove(key)
        .catch((err: unknown) => console.error("Falha ao apagar foto da conta excluída", err)),
    ),
  );
  await recordAudit({
    actorId: userId,
    action: "user.self_delete",
    entityType: "user",
    entityId: userId,
    after: { removed: result.removed, anonymized: result.anonymized },
    ip,
  });

  // A sessão já foi apagada no banco; tira também os cookies (inclusive o cache de 5 minutos).
  const jar = await cookies();
  for (const c of jar.getAll()) {
    // Cookies "__Secure-" só são apagados com o mesmo atributo Secure.
    if (c.name.includes("better-auth.")) {
      jar.set(c.name, "", {
        maxAge: 0,
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: c.name.startsWith("__Secure-"),
      });
    }
  }
  redirect("/conta-excluida");
}
