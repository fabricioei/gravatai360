"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import { IDEA_STATUS, REPORT_CATEGORY, REPORT_STATUS, consultationSchema } from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { notifyUsers } from "@/lib/notify";
import { storage } from "@/lib/storage";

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
  let what = "";
  let approvedBody = "";
  let removePhoto: string | null = null;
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
      what = "Sua ideia";
      approvedBody = `"${title}" já está publicada e pode receber apoios.`;
    } else if (item.targetType === "question") {
      const q = await tx.citizenQuestion.update({
        where: { id: item.targetId },
        data: { status: approved ? "FORWARDING_AUTHORIZED" : "REJECTED" },
      });
      author = q.userId;
      url = `/minha-voz/${q.protocol}`;
      title = q.subject;
      what = "Sua pergunta";
      approvedBody = `"${title}" foi aprovada e será encaminhada ao representante.`;
    } else if (item.targetType === "report") {
      const before = await tx.citizenReport.findUniqueOrThrow({ where: { id: item.targetId } });
      // Recusado: a foto é apagada (não há motivo para guardar imagem que não será publicada).
      const r = await tx.citizenReport.update({
        where: { id: item.targetId },
        data: approved ? { status: "REGISTERED" } : { status: "REJECTED", photoKey: null },
      });
      if (!approved) removePhoto = before.photoKey;
      author = r.userId;
      url = `/meu-bairro/problemas/${r.id}`;
      title = `${REPORT_CATEGORY[r.category]}: ${r.locationHint ?? ""}`;
      what = "Seu registro";
      approvedBody = `"${title}" já está publicado e pode receber apoios dos vizinhos.`;
    } else if (item.targetType === "comment") {
      const c = await tx.comment.update({
        where: { id: item.targetId },
        data: { moderation: approved ? "APPROVED" : "REJECTED" },
      });
      const opinion = c.targetType === "topic";
      // Aprovação de comentário não gera aviso; a de opinião do mural, sim (é o ponto de partida dela).
      author = approved && !opinion ? null : c.userId;
      url =
        c.targetType === "report"
          ? `/meu-bairro/problemas/${c.targetId}`
          : c.targetType === "idea"
            ? `/ideias/${c.targetId}`
            : c.targetType === "bill"
              ? `/projetos-de-lei/${c.targetId}#opiniao`
              : opinion
                ? "/participacao#mural"
                : "/";
      title = c.body.slice(0, 60);
      what = opinion ? "Sua opinião" : "Seu comentário";
      approvedBody = `"${title}" já aparece no mural, com o seu primeiro nome.`;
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
  if (removePhoto)
    await storage()
      .remove(removePhoto)
      .catch(() => undefined);
  if (author) {
    const fem = what !== "Seu registro" && what !== "Seu comentário";
    await notifyUsers([author], {
      title: approved
        ? `${what} foi ${fem ? "aprovada" : "aprovado"}`
        : `${what} não foi ${fem ? "aprovada" : "aprovado"}`,
      body: approved ? approvedBody : `"${title}". Motivo: ${reason}`,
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

const reportStatusSchema = z.object({
  reportId: id,
  status: z.enum(["FORWARDED", "ACKNOWLEDGED", "RESOLVED", "DUPLICATE"]),
  forwardedTo: z.string().trim().max(200).optional(),
  duplicateOfId: z.string().trim().max(64).optional(),
});

/** Andamento de um problema publicado: encaminhado (com canal), recebido, resolvido ou duplicado. */
export async function setReportStatus(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const d = reportStatusSchema.parse(Object.fromEntries(fd));
  const r = await prisma.citizenReport.findUnique({ where: { id: d.reportId } });
  if (!r || !["REGISTERED", "FORWARDED", "ACKNOWLEDGED"].includes(r.status))
    throw new Error("Registro não está aberto.");
  if (d.status === "FORWARDED" && (!d.forwardedTo || d.forwardedTo.length < 3))
    throw new Error("Informe para onde e por qual canal foi encaminhado.");
  if (d.status === "DUPLICATE") {
    const orig = d.duplicateOfId
      ? await prisma.citizenReport.findFirst({
          where: {
            id: d.duplicateOfId,
            status: { in: ["REGISTERED", "FORWARDED", "ACKNOWLEDGED", "RESOLVED"] },
          },
        })
      : null;
    if (!orig || orig.id === r.id)
      throw new Error("Informe o identificador do registro original publicado.");
  }
  await prisma.citizenReport.update({
    where: { id: r.id },
    data: {
      status: d.status,
      ...(d.status === "FORWARDED" ? { forwardedTo: d.forwardedTo, forwardedAt: new Date() } : {}),
      ...(d.status === "DUPLICATE" ? { duplicateOfId: d.duplicateOfId } : {}),
    },
  });
  await recordAudit({
    actorId: viewer.user.id,
    action: "report.status",
    entityType: "report",
    entityId: r.id,
    before: { status: r.status },
    after: {
      status: d.status,
      forwardedTo: d.forwardedTo ?? null,
      duplicateOfId: d.duplicateOfId ?? null,
    },
    ip: await clientIp(),
  });
  const supporters = await prisma.reportSupport.findMany({
    where: { reportId: r.id },
    select: { userId: true },
  });
  await notifyUsers([r.userId, ...supporters.map((s) => s.userId)], {
    title: "Problema registrado mudou de situação",
    body: `${REPORT_CATEGORY[r.category]} (${r.locationHint ?? ""}): ${REPORT_STATUS[d.status]}.`,
    url: `/meu-bairro/problemas/${r.id}`,
    dedupeKey: `report:${r.id}:status:${d.status}`,
  });
  revalidatePath("/admin/moderacao");
  revalidatePath(`/meu-bairro/problemas/${r.id}`);
  revalidatePath("/meu-bairro");
}
