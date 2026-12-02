"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import { hasPermission } from "@g360/shared";
import { getViewer, safeReturnTo } from "@/lib/authz";

const schema = z.object({
  targetType: z.enum(["REPRESENTATIVE", "BILL"]),
  targetId: z.string().min(1).max(64),
  returnTo: z.string().max(300),
});

/** Acompanhar / deixar de acompanhar um representante ou projeto publicado. */
export async function toggleFollow(fd: FormData) {
  const { targetType, targetId, returnTo } = schema.parse(Object.fromEntries(fd));
  const back = safeReturnTo(returnTo, "/");
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(back)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");

  const exists =
    targetType === "REPRESENTATIVE"
      ? await prisma.representative.count({ where: { id: targetId, status: "PUBLISHED" } })
      : await prisma.legislativeProject.count({ where: { id: targetId, status: "PUBLISHED" } });
  if (!exists) throw new Error("Item não encontrado.");

  const key = { userId_targetType_targetId: { userId: viewer.user.id, targetType, targetId } };
  const current = await prisma.follow.findUnique({ where: key });
  if (current) await prisma.follow.delete({ where: key });
  else await prisma.follow.create({ data: { userId: viewer.user.id, targetType, targetId } });
  revalidatePath(back);
  revalidatePath("/perfil");
}
