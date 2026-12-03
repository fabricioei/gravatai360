"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import { BILL_OPINION_OPTIONS, hasPermission, type BillOpinionOption } from "@g360/shared";
import { getViewer } from "@/lib/authz";

const schema = z.object({
  projectId: z.string().min(1).max(64),
  option: z.enum(Object.keys(BILL_OPINION_OPTIONS) as [BillOpinionOption, ...BillOpinionOption[]]),
});

/**
 * "Qual é a sua opinião?": uma posição por conta e por matéria (chave única no banco), que pode ser
 * trocada ou retirada. Exige conta com permissão de participar; nada é mostrado por pessoa.
 */
export async function setBillOpinion(fd: FormData) {
  const { projectId, option } = schema.parse({
    projectId: fd.get("projectId"),
    option: fd.get("option"),
  });
  const back = `/projetos-de-lei/${projectId}`;
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(`${back}#opiniao`)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");
  const project = await prisma.legislativeProject.findFirst({
    where: {
      id: projectId,
      status: "PUBLISHED",
      ...(process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" as const } } : {}),
    },
    select: { id: true },
  });
  if (!project) throw new Error("Projeto não encontrado.");
  const key = { projectId_userId: { projectId, userId: viewer.user.id } };
  const current = await prisma.billOpinion.findUnique({ where: key });
  if (current?.option === option) await prisma.billOpinion.delete({ where: key });
  else
    await prisma.billOpinion.upsert({
      where: key,
      update: { option },
      create: { projectId, userId: viewer.user.id, option },
    });
  revalidatePath(back);
}
