"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  PARTICIPATION_DAILY_LIMIT,
  consultationState,
  contentSignals,
  hasPermission,
  ideaSchema,
  questionProtocol,
  questionSchema,
} from "@g360/shared";
import { getViewer, safeReturnTo } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";

export interface FormState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Devolve o que a pessoa digitou, para o formulário não ser apagado quando há erro. */
  values?: Record<string, string>;
}

function typed(fd: FormData) {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries())
    if (typeof v === "string" && !k.startsWith("$")) out[k] = v.slice(0, 6000);
  return out;
}

async function participant(returnTo: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");
  return viewer;
}

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? "form");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

const DAY = 86_400_000;

export async function createIdea(prev: FormState, fd: FormData): Promise<FormState> {
  return { ...(await createIdeaInner(prev, fd)), values: typed(fd) };
}

async function createIdeaInner(_prev: FormState, fd: FormData): Promise<FormState> {
  const viewer = await participant("/ideias/nova");
  const parsed = ideaSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revise os campos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const recent = await prisma.citizenIdea.count({
    where: { userId: viewer.user.id, createdAt: { gte: new Date(Date.now() - DAY) } },
  });
  if (recent >= PARTICIPATION_DAILY_LIMIT.idea) {
    return {
      ok: false,
      message: `Limite de ${PARTICIPATION_DAILY_LIMIT.idea} ideias por dia atingido. Tente amanhã.`,
    };
  }
  const m = await getMunicipality();
  if (!m) return { ok: false, message: "Município não configurado." };
  const d = parsed.data;
  const idea = await prisma.citizenIdea.create({
    data: { ...d, municipalityId: m.id, userId: viewer.user.id, moderation: "PENDING" },
  });
  const signals = contentSignals(d.title, d.problem, d.proposal, d.justification, d.references);
  await prisma.moderationItem.create({
    data: {
      targetType: "idea",
      targetId: idea.id,
      reason: "Nova ideia enviada",
      flags: signals.map((s) => s.label),
    },
  });
  redirect(`/ideias/${idea.id}?enviada=1`);
}

const supportSchema = z.object({ id: z.string().min(1).max(64), returnTo: z.string().max(300) });

export async function toggleIdeaSupport(fd: FormData) {
  const { id, returnTo } = supportSchema.parse(Object.fromEntries(fd));
  const back = safeReturnTo(returnTo, `/ideias/${id}`);
  const viewer = await participant(back);
  const idea = await prisma.citizenIdea.findFirst({
    where: { id, moderation: "APPROVED" },
    select: { userId: true, status: true },
  });
  if (!idea) throw new Error("Ideia não encontrada.");
  if (idea.userId === viewer.user.id) throw new Error("Não é possível apoiar a própria ideia.");
  if (idea.status === "ARCHIVED") throw new Error("Ideia arquivada não recebe apoios.");
  const key = { ideaId_userId: { ideaId: id, userId: viewer.user.id } };
  if (await prisma.ideaSupport.findUnique({ where: key }))
    await prisma.ideaSupport.delete({ where: key });
  else await prisma.ideaSupport.create({ data: { ideaId: id, userId: viewer.user.id } });
  revalidatePath(back);
  revalidatePath("/ideias");
}

export async function createQuestion(prev: FormState, fd: FormData): Promise<FormState> {
  return { ...(await createQuestionInner(prev, fd)), values: typed(fd) };
}

async function createQuestionInner(_prev: FormState, fd: FormData): Promise<FormState> {
  const viewer = await participant("/minha-voz");
  const parsed = questionSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    return {
      ok: false,
      message: "Revise os campos marcados.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }
  const recent = await prisma.citizenQuestion.count({
    where: { userId: viewer.user.id, createdAt: { gte: new Date(Date.now() - DAY) } },
  });
  if (recent >= PARTICIPATION_DAILY_LIMIT.question) {
    return {
      ok: false,
      message: `Limite de ${PARTICIPATION_DAILY_LIMIT.question} perguntas por dia atingido. Tente amanhã.`,
    };
  }
  const m = await getMunicipality();
  const rep = await prisma.representative.findFirst({
    where: { id: parsed.data.representativeId, status: "PUBLISHED", municipalityId: m?.id },
    select: { id: true },
  });
  if (!m || !rep) {
    return { ok: false, fieldErrors: { representativeId: "Escolha um representante da lista." } };
  }
  let protocol = questionProtocol(new Date());
  for (let i = 0; i < 5 && (await prisma.citizenQuestion.count({ where: { protocol } })); i++) {
    protocol = questionProtocol(new Date());
  }
  const q = await prisma.citizenQuestion.create({
    data: {
      protocol,
      municipalityId: m.id,
      userId: viewer.user.id,
      representativeId: rep.id,
      subject: parsed.data.subject,
      body: parsed.data.body,
      visibility: parsed.data.visibility,
      status: "MODERATION",
    },
  });
  await prisma.moderationItem.create({
    data: {
      targetType: "question",
      targetId: q.id,
      reason: "Nova pergunta enviada",
      flags: contentSignals(parsed.data.subject, parsed.data.body).map((s) => s.label),
    },
  });
  redirect(`/minha-voz/${protocol}?enviada=1`);
}

export async function toggleQuestionSupport(fd: FormData) {
  const { id, returnTo } = supportSchema.parse(Object.fromEntries(fd));
  const back = safeReturnTo(returnTo, "/minha-voz");
  const viewer = await participant(back);
  const q = await prisma.citizenQuestion.findFirst({
    where: {
      id,
      visibility: "PUBLIC",
      status: { notIn: ["CREATED", "MODERATION", "REJECTED"] },
    },
    select: { userId: true },
  });
  if (!q) throw new Error("Pergunta não encontrada.");
  if (q.userId === viewer.user.id) throw new Error("A pergunta já é sua.");
  const key = { questionId_userId: { questionId: id, userId: viewer.user.id } };
  if (await prisma.questionSupport.findUnique({ where: key }))
    await prisma.questionSupport.delete({ where: key });
  else await prisma.questionSupport.create({ data: { questionId: id, userId: viewer.user.id } });
  revalidatePath(back);
}

const voteSchema = z.object({
  id: z.string().min(1).max(64),
  option: z.enum(["FAVOR", "AGAINST", "FAVOR_WITH_CHANGES", "NEED_INFO"]),
});

/** Um voto por conta; pode ser trocado enquanto a consulta estiver aberta. */
export async function voteConsultation(fd: FormData) {
  const { id, option } = voteSchema.parse(Object.fromEntries(fd));
  const viewer = await participant(`/consultas/${id}`);
  const c = await prisma.publicConsultation.findUnique({ where: { id } });
  if (!c) throw new Error("Consulta não encontrada.");
  if (consultationState(c) !== "OPEN") throw new Error("Esta consulta não está aberta.");
  await prisma.consultationVote.upsert({
    where: { consultationId_userId: { consultationId: id, userId: viewer.user.id } },
    update: { option, createdAt: new Date() },
    create: { consultationId: id, userId: viewer.user.id, option },
  });
  revalidatePath(`/consultas/${id}`);
}

export async function markAllNotificationsRead() {
  const viewer = await participant("/notificacoes");
  await prisma.notification.updateMany({
    where: { userId: viewer.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/notificacoes");
}
