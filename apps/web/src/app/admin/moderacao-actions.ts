"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import { IDEA_STATUS, consultationSchema } from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { notifyUsers } from "@/lib/notify";

const id = z.string().min(1).max(64);
const note = z.string().trim().max(500).optional();

async function supportersOfQuestion(questionId: string) {
  const rows = await prisma.questionSupport.findMany({
    where: { questionId },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}
async function supportersOfIdea(ideaId: string) {
  const rows = await prisma.ideaSupport.findMany({ where: { ideaId }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

const decisionSchema = z.object({
  itemId: id,
  decision: z.enum(["approve", "reject"]),
  note,
});

/**
 * Decide um item da fila de moderação. Aprovar uma ideia a publica; aprovar uma pergunta autoriza o
 * encaminhamento (e a publica, se for pública). Recusar exige motivo, que vai para o autor.
 */
export async function decideModeration(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const { itemId, decision, note: reason } = decisionSchema.parse(Object.fromEntries(fd));
  if (decision === "reject" && !reason) throw new Error("Informe o motivo da recusa.");
  const item = await prisma.moderationItem.findUnique({ where: { id: itemId } });
  if (!item || (item.status !== "PENDING" && item.status !== "ESCALATED"))
    throw new Error("Item já decidido ou inexistente.");
  const approved = decision === "approve";
  let author: string | null = null;
  let url = "";
  let title = "";
  await prisma.$transaction(async (tx) => {
    await tx.moderationItem.update({
      where: { id: item.id },
      data: {
        status: approved ? "APPROVED" : "REJECTED",
        reviewerId: viewer.user.id,
        decidedAt: new Date(),
        note: reason ?? null,
      },
    });
    if (item.targetType === "idea") {
      const idea = await tx.citizenIdea.update({
        where: { id: item.targetId },
        data: approved
          ? { moderation: "APPROVED", status: "COLLECTING_SUPPORT" }
          : { moderation: "REJECTED" },
      });
      author = idea.userId;
      url = `/ideias/${idea.id}`;
      title = idea.title;
    } else if (item.targetType === "question") {
      const q = await tx.citizenQuestion.update({
        where: { id: item.targetId },
        data: { status: approved ? "FORWARDING_AUTHORIZED" : "REJECTED" },
      });
      author = q.userId;
      url = `/minha-voz/${q.protocol}`;
      title = q.subject;
    } else {
      throw new Error("Tipo de item desconhecido.");
    }
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: `moderation.${decision}`,
    entityType: item.targetType,
    entityId: item.targetId,
    after: { itemId: item.id, note: reason ?? null },
    ip: await clientIp(),
  });
  if (author) {
    const what = item.targetType === "idea" ? "Sua ideia" : "Sua pergunta";
    await notifyUsers([author], {
      title: approved ? `${what} foi aprovada` : `${what} não foi aprovada`,
      body: approved
        ? item.targetType === "idea"
          ? `"${title}" já está publicada e pode receber apoios.`
          : `"${title}" foi aprovada e será encaminhada ao representante.`
        : `"${title}". Motivo: ${reason}`,
      url,
      dedupeKey: `moderation:${item.id}`,
    });
  }
  revalidatePath("/admin/moderacao");
  revalidatePath(url);
}

const deliverySchema = z.object({ questionId: id, channel: z.string().trim().min(3).max(120) });

/** Registra que a pergunta foi entregue ao representante (canal oficial usado). */
export async function registerDelivery(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const { questionId, channel } = deliverySchema.parse(Object.fromEntries(fd));
  const q = await prisma.citizenQuestion.findUnique({ where: { id: questionId } });
  if (!q || q.status !== "FORWARDING_AUTHORIZED")
    throw new Error("Pergunta não está pronta para entrega.");
  const now = new Date();
  await prisma.citizenQuestion.update({
    where: { id: q.id },
    data: { status: "AWAITING_RESPONSE", deliveredAt: now, deliveryChannel: channel },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "question.delivered",
    entityType: "question",
    entityId: q.id,
    before: { status: q.status },
    after: { status: "AWAITING_RESPONSE", channel },
    ip: await clientIp(),
  });
  await notifyUsers([q.userId, ...(await supportersOfQuestion(q.id))], {
    title: "Pergunta entregue ao representante",
    body: `"${q.subject}" foi entregue por ${channel}. Agora aguardamos a resposta.`,
    url: `/minha-voz/${q.protocol}`,
    dedupeKey: `question:${q.id}:delivered`,
  });
  revalidatePath("/admin/moderacao");
  revalidatePath(`/minha-voz/${q.protocol}`);
}

const responseSchema = z.object({
  questionId: id,
  body: z.string().trim().min(10, "Resposta muito curta.").max(5000),
});

/** Registra a resposta recebida do representante, como recebida (sem edição de conteúdo). */
export async function registerResponse(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const { questionId, body } = responseSchema.parse(Object.fromEntries(fd));
  const q = await prisma.citizenQuestion.findUnique({ where: { id: questionId } });
  if (
    !q ||
    !q.representativeId ||
    !["AWAITING_RESPONSE", "ANSWERED", "FOLLOW_UP"].includes(q.status)
  )
    throw new Error("Pergunta não está aguardando resposta.");
  const now = new Date();
  const r = await prisma.$transaction(async (tx) => {
    const resp = await tx.representativeResponse.create({
      data: {
        questionId: q.id,
        representativeId: q.representativeId!,
        authorUserId: viewer.user.id,
        body,
        moderation: "APPROVED",
      },
    });
    await tx.citizenQuestion.update({
      where: { id: q.id },
      data: { status: "ANSWERED", answeredAt: q.answeredAt ?? now },
    });
    return resp;
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "question.answered",
    entityType: "question",
    entityId: q.id,
    before: { status: q.status },
    after: { status: "ANSWERED", responseId: r.id },
    ip: await clientIp(),
  });
  await notifyUsers([q.userId, ...(await supportersOfQuestion(q.id))], {
    title: "Sua pergunta recebeu resposta",
    body: `"${q.subject}" tem uma resposta publicada.`,
    url: `/minha-voz/${q.protocol}`,
    dedupeKey: `response:${r.id}`,
  });
  revalidatePath("/admin/moderacao");
  revalidatePath(`/minha-voz/${q.protocol}`);
}

const ideaStatusSchema = z.object({
  ideaId: id,
  status: z.enum(
    Object.keys(IDEA_STATUS) as [keyof typeof IDEA_STATUS, ...(keyof typeof IDEA_STATUS)[]],
  ),
});

export async function setIdeaStatus(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const { ideaId, status } = ideaStatusSchema.parse(Object.fromEntries(fd));
  const idea = await prisma.citizenIdea.findUnique({ where: { id: ideaId } });
  if (!idea || idea.moderation !== "APPROVED") throw new Error("Ideia não publicada.");
  if (idea.status === status) return;
  await prisma.citizenIdea.update({ where: { id: idea.id }, data: { status } });
  await recordAudit({
    actorId: viewer.user.id,
    action: "idea.status",
    entityType: "idea",
    entityId: idea.id,
    before: { status: idea.status },
    after: { status },
    ip: await clientIp(),
  });
  await notifyUsers([idea.userId, ...(await supportersOfIdea(idea.id))], {
    title: "Ideia mudou de etapa",
    body: `"${idea.title}": ${IDEA_STATUS[status]}.`,
    url: `/ideias/${idea.id}`,
    dedupeKey: `idea:${idea.id}:status:${status}`,
  });
  revalidatePath("/admin/moderacao");
  revalidatePath(`/ideias/${idea.id}`);
  revalidatePath("/ideias");
}

export interface ConsultationFormState {
  ok: boolean;
  message?: string;
}

/** Datas do formulário vêm como horário local de Brasília (sem fuso). */
function brasilia(local: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? `${local}:00-03:00` : local;
}

export async function createConsultation(
  _prev: ConsultationFormState,
  fd: FormData,
): Promise<ConsultationFormState> {
  const viewer = await authorizeAction("content.publish");
  const raw = Object.fromEntries(fd) as Record<string, string>;
  const parsed = consultationSchema.safeParse({
    title: raw.title,
    description: raw.description,
    opensAt: brasilia(raw.opensAt ?? ""),
    closesAt: brasilia(raw.closesAt ?? ""),
    projectId: raw.projectId || undefined,
  });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const d = parsed.data;
  if (d.projectId && !(await prisma.legislativeProject.findUnique({ where: { id: d.projectId } })))
    return { ok: false, message: "Projeto relacionado não encontrado." };
  const c = await prisma.publicConsultation.create({
    data: {
      title: d.title,
      description: d.description,
      opensAt: new Date(d.opensAt),
      closesAt: new Date(d.closesAt),
      projectId: d.projectId ?? null,
    },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "consultation.create",
    entityType: "consultation",
    entityId: c.id,
    after: { title: c.title, opensAt: c.opensAt.toISOString(), closesAt: c.closesAt.toISOString() },
    ip: await clientIp(),
  });
  revalidatePath("/consultas");
  revalidatePath("/admin/consultas");
  return { ok: true, message: "Consulta criada." };
}
