/**
 * Direitos do titular (LGPD, art. 18): exportar os próprios dados e excluir a conta.
 *
 * Exclusão = anonimização. A linha do usuário fica (as contribuições públicas e a auditoria apontam para ela),
 * mas sem nome, e-mail, bairro ou meio de entrar. O que nunca foi público é apagado; o que já foi publicado e
 * recebeu apoio de outras pessoas continua no ar, assinado como "Conta excluída".
 */
import {
  DELETED_USER_NAME,
  PUBLIC_QUESTION_STATUSES,
  PUBLIC_REPORT_STATUSES,
  deletedUserEmail,
} from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";

export const ACCOUNT_EXPORT_FORMAT = "g360.conta/v1";

/**
 * Tudo o que o Gravataí360 guarda sobre a pessoa, num JSON legível. Ficam de fora só os segredos que
 * permitiriam entrar na conta (hash da senha, tokens de sessão e de login social, segredo do MFA).
 */
export async function exportUserData(prisma: PrismaClient, userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      neighborhoodSlug: true,
      twoFactorEnabled: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!user) return null;
  const [
    roles,
    preferences,
    accounts,
    sessions,
    follows,
    notifications,
    ideas,
    ideaSupports,
    reports,
    reportSupports,
    questions,
    questionSupports,
    comments,
    consultationVotes,
    aiQueries,
    billOpinions,
  ] = await Promise.all([
    prisma.userRole.findMany({ where: { userId }, select: { roleKey: true, grantedAt: true } }),
    prisma.userPreference.findUnique({
      where: { userId },
      select: {
        fontScale: true,
        theme: true,
        digestFrequency: true,
        channels: true,
        keepAiHistory: true,
        updatedAt: true,
      },
    }),
    prisma.account.findMany({
      where: { userId },
      select: { providerId: true, createdAt: true },
    }),
    prisma.session.findMany({
      where: { userId },
      select: { createdAt: true, expiresAt: true, userAgent: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.follow.findMany({
      where: { userId },
      select: { targetType: true, targetId: true, frequency: true, createdAt: true },
    }),
    prisma.notification.findMany({
      where: { userId },
      select: { channel: true, title: true, body: true, url: true, readAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.citizenIdea.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        problem: true,
        justification: true,
        proposal: true,
        beneficiaries: true,
        estimatedCosts: true,
        competence: true,
        references: true,
        category: true,
        status: true,
        moderation: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.ideaSupport.findMany({ where: { userId }, select: { ideaId: true, createdAt: true } }),
    prisma.citizenReport.findMany({
      where: { userId },
      select: {
        id: true,
        protocol: true,
        category: true,
        title: true,
        description: true,
        locationHint: true,
        anonymous: true,
        photoKey: true,
        status: true,
        forwardedTo: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.reportSupport.findMany({
      where: { userId },
      select: { reportId: true, createdAt: true },
    }),
    prisma.citizenQuestion.findMany({
      where: { userId },
      select: {
        protocol: true,
        agencyName: true,
        representativeId: true,
        subject: true,
        body: true,
        visibility: true,
        status: true,
        createdAt: true,
        answeredAt: true,
      },
    }),
    prisma.questionSupport.findMany({
      where: { userId },
      select: { questionId: true, createdAt: true },
    }),
    prisma.comment.findMany({
      where: { userId },
      select: {
        id: true,
        targetType: true,
        targetId: true,
        body: true,
        moderation: true,
        createdAt: true,
        editedAt: true,
        deletedAt: true,
      },
    }),
    prisma.consultationVote.findMany({
      where: { userId },
      select: { consultationId: true, option: true, createdAt: true },
    }),
    prisma.aiQuery.findMany({
      where: { userId },
      select: { question: true, status: true, answer: true, sources: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.billOpinion.findMany({
      where: { userId },
      select: { projectId: true, option: true, createdAt: true, updatedAt: true },
    }),
  ]);
  return {
    formato: ACCOUNT_EXPORT_FORMAT,
    geradoEm: new Date().toISOString(),
    observacao:
      "Dados da sua conta no Gravataí360. Não incluímos a senha, os códigos de acesso nem o segredo da " +
      "verificação em duas etapas. Endereços IP nunca são guardados em claro.",
    conta: user,
    papeis: roles,
    preferencias: preferences,
    formasDeEntrar: accounts.map((a) => ({
      tipo: a.providerId === "credential" ? "e-mail e senha" : a.providerId,
      desde: a.createdAt,
    })),
    sessoes: sessions,
    acompanhamentos: follows,
    avisos: notifications,
    ideias: ideas,
    apoiosAIdeias: ideaSupports,
    problemasDoBairro: reports.map(({ photoKey, ...r }) => ({ ...r, temFoto: Boolean(photoKey) })),
    apoiosAProblemas: reportSupports,
    perguntas: questions,
    apoiosAPerguntas: questionSupports,
    comentarios: comments,
    votosEmConsultas: consultationVotes,
    opinioesEmProjetosDeLei: billOpinions,
    perguntasAoGravi: aiQueries,
  };
}

export class LastSuperadminError extends Error {
  constructor() {
    super(
      "Esta é a única conta de superadministrador. Passe o papel a outra pessoa antes de excluir.",
    );
    this.name = "LastSuperadminError";
  }
}

export interface DeleteAccountResult {
  /** Fotos de problemas nunca publicados: o chamador apaga do armazenamento depois da transação. */
  photoKeys: string[];
  removed: { ideas: number; reports: number; questions: number; comments: number };
  anonymized: { ideas: number; reports: number; questions: number };
}

/**
 * Exclui a conta: tudo numa transação. Depois dela a pessoa não consegue mais entrar (sem senha, sem login
 * social, sem sessão) e o e-mail original fica livre para um cadastro novo.
 */
export async function deleteUserAccount(
  prisma: PrismaClient,
  userId: string,
): Promise<DeleteAccountResult> {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, deletedAt: true, roles: { select: { roleKey: true } } },
    });
    if (!user) throw new Error("Conta não encontrada.");
    if (user.deletedAt) {
      return {
        photoKeys: [],
        removed: { ideas: 0, reports: 0, questions: 0, comments: 0 },
        anonymized: { ideas: 0, reports: 0, questions: 0 },
      };
    }
    if (user.roles.some((r) => r.roleKey === "SUPERADMIN")) {
      const others = await tx.userRole.count({
        where: { roleKey: "SUPERADMIN", userId: { not: userId }, user: { deletedAt: null } },
      });
      if (others === 0) throw new LastSuperadminError();
    }

    // 1) O que nunca foi público sai de vez.
    const privateIdeas = await tx.citizenIdea.findMany({
      where: { userId, moderation: { not: "APPROVED" } },
      select: { id: true },
    });
    const privateReports = await tx.citizenReport.findMany({
      where: { userId, status: { notIn: [...PUBLIC_REPORT_STATUSES] } },
      select: { id: true, photoKey: true, media: { select: { key: true } } },
    });
    const privateQuestions = await tx.citizenQuestion.findMany({
      where: {
        userId,
        responses: { none: {} },
        OR: [
          { visibility: { not: "PUBLIC" } },
          { status: { notIn: [...PUBLIC_QUESTION_STATUSES] } },
        ],
      },
      select: { id: true },
    });
    const ideaIds = privateIdeas.map((i) => i.id);
    const reportIds = privateReports.map((r) => r.id);
    const questionIds = privateQuestions.map((q) => q.id);
    const ownComments = await tx.comment.findMany({ where: { userId }, select: { id: true } });
    const commentIds = ownComments.map((c) => c.id);

    await tx.moderationItem.deleteMany({
      where: {
        OR: [
          { targetType: "idea", targetId: { in: ideaIds } },
          { targetType: "report", targetId: { in: reportIds } },
          { targetType: "question", targetId: { in: questionIds } },
          { targetType: "comment", targetId: { in: commentIds } },
        ],
      },
    });
    await tx.citizenIdea.deleteMany({ where: { id: { in: ideaIds } } });
    await tx.citizenReport.deleteMany({ where: { id: { in: reportIds } } });
    await tx.citizenQuestion.deleteMany({ where: { id: { in: questionIds } } });
    // Comentários saem da conversa; as respostas de outras pessoas continuam (o fio não quebra).
    const comments = await tx.comment.updateMany({
      where: { userId, deletedAt: null },
      data: { body: "", deletedAt: new Date() },
    });

    // 2) Dados de uso pessoal.
    await tx.aiQuery.deleteMany({ where: { userId } });
    await tx.consultationVote.deleteMany({ where: { userId } });
    await tx.billOpinion.deleteMany({ where: { userId } });
    await tx.ideaSupport.deleteMany({ where: { userId } });
    await tx.reportSupport.deleteMany({ where: { userId } });
    await tx.questionSupport.deleteMany({ where: { userId } });
    await tx.follow.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.userPreference.deleteMany({ where: { userId } });
    await tx.representativeStaff.deleteMany({ where: { userId } });
    await tx.userRole.deleteMany({ where: { userId } });
    await tx.securityEvent.updateMany({ where: { userId }, data: { userId: null } });

    // 3) Meios de entrar.
    await tx.session.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.passkey.deleteMany({ where: { userId } });

    // 4) A identidade vira um registro anônimo.
    await tx.user.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_NAME,
        email: deletedUserEmail(userId),
        emailVerified: false,
        image: null,
        neighborhoodSlug: null,
        twoFactorEnabled: false,
        deletedAt: new Date(),
      },
    });

    const [ideasLeft, reportsLeft, questionsLeft] = await Promise.all([
      tx.citizenIdea.count({ where: { userId } }),
      tx.citizenReport.count({ where: { userId } }),
      tx.citizenQuestion.count({ where: { userId } }),
    ]);
    return {
      // Capa antiga e fotos da galeria (as linhas de report_media saem junto, em cascata).
      photoKeys: [
        ...new Set(privateReports.flatMap((r) => [r.photoKey, ...r.media.map((m) => m.key)])),
      ].filter((k): k is string => Boolean(k)),
      removed: {
        ideas: ideaIds.length,
        reports: reportIds.length,
        questions: questionIds.length,
        comments: comments.count,
      },
      anonymized: { ideas: ideasLeft, reports: reportsLeft, questions: questionsLeft },
    };
  });
}
