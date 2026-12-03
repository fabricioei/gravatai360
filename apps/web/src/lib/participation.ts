import "server-only";
import { prisma } from "@g360/database";
import { DELETED_USER_NAME, PUBLIC_QUESTION_STATUSES } from "@g360/shared";
import { getMunicipality } from "./data";

/** Só o primeiro nome do autor aparece em público (minimização de dados). */
export function publicName(name: string | null | undefined) {
  if (name === DELETED_USER_NAME) return DELETED_USER_NAME;
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first || "Cidadão";
}

export const PAGE_SIZE = 20;

export async function listIdeas(f: {
  category?: string;
  order: "recentes" | "apoios";
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1 };
  const where = {
    municipalityId: m.id,
    moderation: "APPROVED" as const,
    ...(f.category ? { category: f.category } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.citizenIdea.findMany({
      where,
      orderBy:
        f.order === "apoios"
          ? [{ supports: { _count: "desc" } }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true } }, _count: { select: { supports: true } } },
    }),
    prisma.citizenIdea.count({ where }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Ideia aprovada (público) ou do próprio autor / moderação (ainda pendente). */
export async function getIdea(id: string, viewer?: { userId: string; canModerate: boolean }) {
  const idea = await prisma.citizenIdea.findUnique({
    where: { id },
    include: { user: { select: { name: true } }, _count: { select: { supports: true } } },
  });
  if (!idea) return null;
  const isOwner = viewer?.userId === idea.userId;
  if (idea.moderation !== "APPROVED" && !isOwner && !viewer?.canModerate) return null;
  const supported = viewer
    ? Boolean(
        await prisma.ideaSupport.findUnique({
          where: { ideaId_userId: { ideaId: id, userId: viewer.userId } },
        }),
      )
    : false;
  return { ...idea, isOwner, supported };
}

export async function listPublicQuestions(page: number) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1 };
  const where = {
    municipalityId: m.id,
    visibility: "PUBLIC" as const,
    status: { in: [...PUBLIC_QUESTION_STATUSES] },
  };
  const [rows, total] = await Promise.all([
    prisma.citizenQuestion.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        user: { select: { name: true } },
        representative: { select: { ballotName: true, slug: true } },
        _count: { select: { supports: true, responses: true } },
      },
    }),
    prisma.citizenQuestion.count({ where }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getQuestion(
  protocol: string,
  viewer?: { userId: string; canModerate: boolean },
) {
  const q = await prisma.citizenQuestion.findUnique({
    where: { protocol },
    include: {
      user: { select: { name: true } },
      representative: { select: { ballotName: true, slug: true } },
      responses: { where: { moderation: "APPROVED" }, orderBy: { createdAt: "asc" } },
      _count: { select: { supports: true } },
    },
  });
  if (!q) return null;
  const isOwner = viewer?.userId === q.userId;
  const isPublic =
    q.visibility === "PUBLIC" && (PUBLIC_QUESTION_STATUSES as readonly string[]).includes(q.status);
  if (!isPublic && !isOwner && !viewer?.canModerate) return null;
  const supported = viewer
    ? Boolean(
        await prisma.questionSupport.findUnique({
          where: { questionId_userId: { questionId: q.id, userId: viewer.userId } },
        }),
      )
    : false;
  return { ...q, isOwner, supported, isPublic };
}

export async function listConsultations() {
  return prisma.publicConsultation.findMany({
    orderBy: { closesAt: "desc" },
    include: { _count: { select: { votes: true } } },
    take: 100,
  });
}

export async function getConsultation(id: string, userId?: string) {
  const c = await prisma.publicConsultation.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, kind: true, number: true, year: true, status: true } },
    },
  });
  if (!c) return null;
  const [tally, mine] = await Promise.all([
    prisma.consultationVote.groupBy({
      by: ["option"],
      where: { consultationId: id },
      _count: { _all: true },
    }),
    userId
      ? prisma.consultationVote.findUnique({
          where: { consultationId_userId: { consultationId: id, userId } },
        })
      : null,
  ]);
  return {
    ...c,
    tally: Object.fromEntries(tally.map((t) => [t.option, t._count._all])) as Partial<
      Record<string, number>
    >,
    total: tally.reduce((a, t) => a + t._count._all, 0),
    myVote: mine?.option ?? null,
  };
}
