"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  IDEA_STATUS,
  OPEN_REPORT_STATUSES,
  PUBLIC_REPORT_STATUSES,
  REPORT_CATEGORY,
  REPORT_STATUS,
  consultationSchema,
} from "@g360/shared";
import { recordAudit } from "@/lib/audit";
import { authorizeAction, clientIp } from "@/lib/admin-auth";
import { notifyUsers } from "@/lib/notify";
import { reportUrl } from "@/lib/reports";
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
  let removePhotos: string[] = [];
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
      const before = await tx.citizenReport.findUniqueOrThrow({
        where: { id: item.targetId },
        include: { media: { select: { key: true } } },
      });
      // Recusada: as fotos são apagadas (não há motivo para guardar imagem que não será publicada).
      const r = await tx.citizenReport.update({
        where: { id: item.targetId },
        data: approved
          ? {
              status: "REGISTERED",
              validatedAt: new Date(),
              events: { create: { type: "VALIDATED", actorUserId: viewer.user.id } },
            }
          : { status: "REJECTED", photoKey: null },
      });
      if (!approved) {
        removePhotos = [
          ...new Set([...before.media.map((m) => m.key), before.photoKey].filter(Boolean)),
        ] as string[];
        await tx.reportMedia.deleteMany({ where: { reportId: r.id } });
      }
      author = r.userId;
      url = reportUrl(r);
      title = r.title ?? `${REPORT_CATEGORY[r.category]}: ${r.locationHint ?? ""}`;
      what = "Seu registro";
      approvedBody = `"${title}" (protocolo ${r.protocol ?? "—"}) foi validada e já está publicada. Os vizinhos podem apoiar.`;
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
          ? `/meu-bairro/ocorrencias/${c.targetId}`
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
  for (const key of removePhotos)
    await storage()
      .remove(key)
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

const REPORT_TRANSITIONS = [
  "FORWARDED",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "SOLUTION_REPORTED",
  "RESOLVED",
  "REOPENED",
  "DUPLICATE",
] as const;
type ReportTransition = (typeof REPORT_TRANSITIONS)[number];

/** Evento da linha do tempo gerado por cada mudança de situação. */
const TRANSITION_EVENT: Record<ReportTransition, string> = {
  FORWARDED: "FORWARDED",
  ACKNOWLEDGED: "AGENCY_ACKNOWLEDGED",
  IN_PROGRESS: "IN_PROGRESS",
  SOLUTION_REPORTED: "SOLUTION_REPORTED",
  RESOLVED: "SOLUTION_CONFIRMED",
  REOPENED: "REOPENED",
  DUPLICATE: "DUPLICATE",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const reportStatusSchema = z.object({
  reportId: id,
  status: z.enum(REPORT_TRANSITIONS),
  forwardedTo: optionalText(200),
  note: optionalText(1000),
  externalProtocol: optionalText(80),
  expectedAt: z
    .string()
    .trim()
    .optional()
    .transform((v) =>
      v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00-03:00`) : undefined,
    ),
  duplicateOfId: optionalText(64),
});

/**
 * Andamento de uma ocorrência publicada. Cada mudança vira um evento da linha do tempo e fica na
 * auditoria. Regra firme: "solução confirmada" exige dizer como foi confirmada (foto, visita ou
 * confirmação do morador); uma resposta, sozinha, nunca resolve a ocorrência.
 */
export async function setReportStatus(fd: FormData) {
  const viewer = await authorizeAction("moderation.review");
  const d = reportStatusSchema.parse(Object.fromEntries(fd));
  const r = await prisma.citizenReport.findUnique({ where: { id: d.reportId } });
  const reopenable = ["RESOLVED", "SOLUTION_REPORTED"];
  if (
    !r ||
    !(
      (OPEN_REPORT_STATUSES as readonly string[]).includes(r.status) ||
      (d.status === "REOPENED" && reopenable.includes(r.status))
    ) ||
    r.status === "UNDER_MODERATION"
  )
    throw new Error("Ocorrência não está aberta.");
  if (d.status === "REOPENED" && !reopenable.includes(r.status))
    throw new Error("Só é possível reabrir uma ocorrência com solução informada ou confirmada.");
  if (d.status === "FORWARDED" && (!d.forwardedTo || d.forwardedTo.length < 3))
    throw new Error("Informe para onde e por qual canal foi encaminhada.");
  if (d.status === "RESOLVED" && (!d.note || d.note.length < 10))
    throw new Error(
      "Para confirmar a solução, descreva como foi confirmada (foto, visita ou confirmação do morador).",
    );
  if (d.status === "REOPENED" && (!d.note || d.note.length < 5))
    throw new Error("Informe o motivo da reabertura.");
  let duplicateOf: { id: string } | null = null;
  if (d.status === "DUPLICATE") {
    duplicateOf = d.duplicateOfId
      ? await prisma.citizenReport.findFirst({
          where: {
            OR: [{ id: d.duplicateOfId }, { protocol: d.duplicateOfId }],
            status: { in: [...PUBLIC_REPORT_STATUSES] },
          },
          select: { id: true },
        })
      : null;
    if (!duplicateOf || duplicateOf.id === r.id)
      throw new Error("Informe o protocolo da ocorrência original publicada.");
  }
  const now = new Date();
  await prisma.citizenReport.update({
    where: { id: r.id },
    data: {
      status: d.status,
      ...(d.status === "FORWARDED" ? { forwardedTo: d.forwardedTo, forwardedAt: now } : {}),
      ...(d.status === "DUPLICATE" ? { duplicateOfId: duplicateOf!.id } : {}),
      ...(d.status === "ACKNOWLEDGED" && !r.firstResponseAt ? { firstResponseAt: now } : {}),
      ...(d.status === "RESOLVED" ? { resolvedAt: now } : {}),
      ...(d.status === "REOPENED" ? { resolvedAt: null, reopenCount: { increment: 1 } } : {}),
      events: {
        create: {
          type: TRANSITION_EVENT[d.status],
          actorUserId: viewer.user.id,
          body: d.note ?? null,
          target: d.status === "FORWARDED" ? d.forwardedTo : null,
          externalProtocol: d.externalProtocol ?? null,
          expectedAt: d.expectedAt ?? null,
        },
      },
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
      note: d.note ?? null,
      externalProtocol: d.externalProtocol ?? null,
      expectedAt: d.expectedAt?.toISOString() ?? null,
      duplicateOfId: duplicateOf?.id ?? null,
    },
    ip: await clientIp(),
  });
  const supporters = await prisma.reportSupport.findMany({
    where: { reportId: r.id },
    select: { userId: true },
  });
  const url = reportUrl(r);
  await notifyUsers([r.userId, ...supporters.map((s) => s.userId)], {
    title: "Ocorrência mudou de situação",
    body: `${r.title ?? REPORT_CATEGORY[r.category]} (${r.protocol ?? ""}): ${REPORT_STATUS[d.status]}.`,
    url,
    dedupeKey: `report:${r.id}:status:${d.status}:${r.reopenCount}`,
  });
  revalidatePath("/admin/moderacao");
  revalidatePath(url);
  revalidatePath("/meu-bairro");
}
