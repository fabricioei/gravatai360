"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@g360/database";
import {
  COMMENT_TARGETS,
  HONEYPOT_FIELD,
  PARTICIPATION_DAILY_LIMIT,
  PUBLIC_REPORT_STATUSES,
  commentSchema,
  contentSignals,
  hasPermission,
  normalizeForDuplicate,
  opinionSchema,
  type CommentTarget,
} from "@g360/shared";
import { getViewer } from "@/lib/authz";

export interface CommentFormState {
  ok: boolean;
  message?: string;
  /** Devolve o texto quando há erro, para a pessoa não perder o que escreveu. */
  body?: string;
  topic?: string;
}

const DAY = 86_400_000;

function pathFor(targetType: CommentTarget, targetId: string) {
  if (targetType === "report") return `/meu-bairro/ocorrencias/${targetId}`;
  if (targetType === "idea") return `/ideias/${targetId}`;
  if (targetType === "bill") return `/projetos-de-lei/${targetId}#opiniao`;
  return "/participacao";
}

async function participant(returnTo: string) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/entrar?retorno=${encodeURIComponent(returnTo)}`);
  if (!hasPermission(viewer.roles, "citizen.participate")) redirect("/acesso-negado");
  return viewer;
}

/** O alvo existe e está público? Só se comenta o que todos podem ver. */
async function targetIsOpen(targetType: CommentTarget, targetId: string) {
  if (targetType === "report")
    return Boolean(
      await prisma.citizenReport.findFirst({
        where: { id: targetId, status: { in: [...PUBLIC_REPORT_STATUSES] } },
        select: { id: true },
      }),
    );
  if (targetType === "idea")
    return Boolean(
      await prisma.citizenIdea.findFirst({
        where: { id: targetId, moderation: "APPROVED", status: { not: "ARCHIVED" } },
        select: { id: true },
      }),
    );
  if (targetType === "bill")
    return Boolean(
      await prisma.legislativeProject.findFirst({
        where: {
          id: targetId,
          status: "PUBLISHED",
          ...(process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" as const } } : {}),
        },
        select: { id: true },
      }),
    );
  return true; // tema do mural: validado pelo schema
}

/**
 * Proteções comuns a todo comentário: campo-isca, limite diário e texto repetido.
 * Tudo começa pendente e só aparece depois da moderação humana.
 */
async function saveComment(
  userId: string,
  targetType: CommentTarget,
  targetId: string,
  body: string,
  reason: string,
): Promise<CommentFormState> {
  const since = new Date(Date.now() - DAY);
  const recent = await prisma.comment.findMany({
    where: { userId, createdAt: { gte: since } },
    select: { body: true },
    take: PARTICIPATION_DAILY_LIMIT.comment + 1,
  });
  if (recent.length >= PARTICIPATION_DAILY_LIMIT.comment)
    return {
      ok: false,
      message: `Limite de ${PARTICIPATION_DAILY_LIMIT.comment} mensagens por dia atingido. Tente amanhã.`,
      body,
    };
  const norm = normalizeForDuplicate(body);
  if (recent.some((r) => normalizeForDuplicate(r.body) === norm))
    return { ok: false, message: "Você já enviou este mesmo texto hoje.", body };

  const c = await prisma.comment.create({ data: { userId, targetType, targetId, body } });
  await prisma.moderationItem.create({
    data: {
      targetType: "comment",
      targetId: c.id,
      reason,
      flags: contentSignals(body).map((s) => s.label),
    },
  });
  return { ok: true };
}

const targetSchema = z.object({
  targetType: z.enum(COMMENT_TARGETS),
  targetId: z.string().min(1).max(64),
});

/** Comentário num registro do bairro ou numa ideia. */
export async function createComment(
  _prev: CommentFormState,
  fd: FormData,
): Promise<CommentFormState> {
  const t = targetSchema.safeParse({
    targetType: fd.get("targetType"),
    targetId: fd.get("targetId"),
  });
  if (!t.success || t.data.targetType === "topic")
    return { ok: false, message: "Não foi possível identificar onde comentar." };
  const { targetType, targetId } = t.data;
  const back = pathFor(targetType, targetId);
  const viewer = await participant(back);
  const raw = String(fd.get("body") ?? "");
  if (fd.get(HONEYPOT_FIELD)) return { ok: true, message: "Comentário enviado." };
  const parsed = commentSchema.safeParse({ body: raw });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]!.message, body: raw.slice(0, 1000) };
  if (!(await targetIsOpen(targetType, targetId)))
    return { ok: false, message: "Esta página não aceita comentários agora." };
  const r = await saveComment(
    viewer.user.id,
    targetType,
    targetId,
    parsed.data.body,
    "Novo comentário",
  );
  if (!r.ok) return r;
  revalidatePath(back.replace(/#.*$/, ""));
  return { ok: true, message: "Comentário enviado. Ele aparece para todos depois da revisão." };
}

/** Opinião no mural "O que você acha", por tema. */
export async function createOpinion(
  _prev: CommentFormState,
  fd: FormData,
): Promise<CommentFormState> {
  const viewer = await participant("/participacao#opinar");
  const raw = { topic: String(fd.get("topic") ?? ""), body: String(fd.get("body") ?? "") };
  if (fd.get(HONEYPOT_FIELD)) return { ok: true, message: "Opinião enviada." };
  const parsed = opinionSchema.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      message: parsed.error.issues[0]!.message,
      body: raw.body.slice(0, 1000),
      topic: raw.topic,
    };
  const r = await saveComment(
    viewer.user.id,
    "topic",
    parsed.data.topic,
    parsed.data.body,
    "Nova opinião no mural",
  );
  if (!r.ok) return { ...r, topic: parsed.data.topic };
  revalidatePath("/participacao");
  return {
    ok: true,
    message:
      "Recebemos sua opinião. Ela aparece no mural depois da revisão da equipe, com o seu primeiro nome.",
  };
}
