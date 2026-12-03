import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETED_USER_NAME, RETENTION_DAYS, deletedUserEmail } from "@g360/shared";
import { prisma } from "../src/client";
import { LastSuperadminError, deleteUserAccount, exportUserData } from "../src/account";
import { purgeExpiredPersonalData } from "../src/retention";
import {
  databaseLaunchChecks,
  environmentLaunchChecks,
  summarizeLaunchChecks,
} from "../src/launch-check";

const RUN = `t${Date.now()}`;
let municipalityId = "";

async function makeUser(tag: string) {
  const id = `${RUN}-${tag}`;
  await prisma.user.create({
    data: {
      id,
      name: `Maria ${tag} Souza`,
      email: `${id}@exemplo.test`,
      neighborhoodSlug: "centro",
    },
  });
  await prisma.userRole.create({ data: { userId: id, roleKey: "CITIZEN" } });
  await prisma.userPreference.create({ data: { userId: id } });
  await prisma.account.create({
    data: {
      id: `${id}-acc`,
      accountId: id,
      providerId: "credential",
      userId: id,
      password: "hash",
    },
  });
  await prisma.session.create({
    data: {
      id: `${id}-s`,
      token: `${id}-token`,
      userId: id,
      expiresAt: new Date(Date.now() + 86_400_000),
      userAgent: "teste",
    },
  });
  return id;
}

beforeAll(async () => {
  const m = await prisma.municipality.findUniqueOrThrow({ where: { slug: "gravatai" } });
  municipalityId = m.id;
});
afterAll(() => prisma.$disconnect());

describe("exportar meus dados", () => {
  it("traz as contribuições e deixa os segredos de fora", async () => {
    const id = await makeUser("exp");
    await prisma.citizenIdea.create({
      data: {
        municipalityId,
        userId: id,
        title: "Mais árvores",
        problem: "p",
        proposal: "x",
        category: "meio-ambiente",
      },
    });
    await prisma.citizenReport.create({
      data: {
        municipalityId,
        userId: id,
        category: "LIGHTING",
        description: "Poste apagado",
        photoKey: "fotos/segredo.webp",
      },
    });
    await prisma.aiQuery.create({
      data: { userId: id, question: "Quanto custa?", status: "answered" },
    });

    const data = await exportUserData(prisma, id);
    expect(data?.formato).toBe("g360.conta/v1");
    expect(data?.conta.email).toBe(`${id}@exemplo.test`);
    expect(data?.ideias).toHaveLength(1);
    expect(data?.problemasDoBairro[0]).toMatchObject({
      description: "Poste apagado",
      temFoto: true,
    });
    expect(data?.perguntasAoGravi).toHaveLength(1);
    expect(data?.formasDeEntrar).toEqual([expect.objectContaining({ tipo: "e-mail e senha" })]);
    const text = JSON.stringify(data);
    for (const secret of ["hash", `${id}-token`, "fotos/segredo.webp"]) {
      expect(text).not.toContain(`"${secret}"`);
    }
  });

  it("conta inexistente devolve nulo", async () => {
    expect(await exportUserData(prisma, "nao-existe")).toBeNull();
  });
});

describe("excluir conta", () => {
  it("anonimiza, apaga o que não era público e mantém o publicado", async () => {
    const id = await makeUser("del");
    const other = await makeUser("outro");
    const published = await prisma.citizenIdea.create({
      data: {
        municipalityId,
        userId: id,
        title: "Ciclovia",
        problem: "p",
        proposal: "x",
        category: "mobilidade",
        moderation: "APPROVED",
      },
    });
    const pending = await prisma.citizenIdea.create({
      data: {
        municipalityId,
        userId: id,
        title: "Rascunho",
        problem: "p",
        proposal: "x",
        category: "c",
      },
    });
    await prisma.ideaSupport.create({ data: { ideaId: published.id, userId: other } });
    await prisma.ideaSupport.create({ data: { ideaId: published.id, userId: id } });
    const hidden = await prisma.citizenReport.create({
      data: {
        municipalityId,
        userId: id,
        category: "LIGHTING",
        description: "Em moderação",
        photoKey: "fotos/privada.webp",
      },
    });
    const visible = await prisma.citizenReport.create({
      data: {
        municipalityId,
        userId: id,
        category: "LIGHTING",
        description: "Publicado",
        status: "REGISTERED",
        photoKey: "fotos/publica.webp",
      },
    });
    const comment = await prisma.comment.create({
      data: { userId: id, targetType: "idea", targetId: published.id, body: "Meu telefone é…" },
    });
    await prisma.moderationItem.create({
      data: { targetType: "idea", targetId: pending.id, reason: "teste" },
    });
    await prisma.follow.create({
      data: { userId: id, targetType: "REPRESENTATIVE", targetId: "rep" },
    });
    await prisma.notification.create({
      data: { userId: id, channel: "IN_APP", title: "t", body: "b", dedupeKey: "k" },
    });
    await prisma.aiQuery.create({ data: { userId: id, question: "q", status: "answered" } });
    await prisma.securityEvent.create({ data: { kind: "login_failed", userId: id } });

    const r = await deleteUserAccount(prisma, id);

    expect(r.photoKeys).toEqual(["fotos/privada.webp"]);
    expect(r.removed).toMatchObject({ ideas: 1, reports: 1, comments: 1 });
    expect(r.anonymized).toMatchObject({ ideas: 1, reports: 1 });

    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user).toMatchObject({
      name: DELETED_USER_NAME,
      email: deletedUserEmail(id),
      neighborhoodSlug: null,
    });
    expect(user.deletedAt).toBeInstanceOf(Date);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.userRole.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.follow.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.aiQuery.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.securityEvent.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.citizenIdea.findUnique({ where: { id: pending.id } })).toBeNull();
    expect(await prisma.citizenReport.findUnique({ where: { id: hidden.id } })).toBeNull();
    expect(await prisma.citizenReport.findUnique({ where: { id: visible.id } })).not.toBeNull();
    expect(
      await prisma.moderationItem.count({ where: { targetType: "idea", targetId: pending.id } }),
    ).toBe(0);
    // O apoio de outra pessoa continua; o da conta excluída sai.
    expect(await prisma.ideaSupport.count({ where: { ideaId: published.id } })).toBe(1);
    const c = await prisma.comment.findUniqueOrThrow({ where: { id: comment.id } });
    expect(c.body).toBe("");
    expect(c.deletedAt).toBeInstanceOf(Date);

    // Repetir não quebra e não faz nada.
    expect((await deleteUserAccount(prisma, id)).photoKeys).toEqual([]);
    // O e-mail original fica livre para novo cadastro.
    expect(await prisma.user.count({ where: { email: `${id}@exemplo.test` } })).toBe(0);
  });

  it("não deixa o último superadministrador se excluir", async () => {
    const id = await makeUser("super");
    await prisma.userRole.create({ data: { userId: id, roleKey: "SUPERADMIN" } });
    const others = await prisma.userRole.findMany({
      where: { roleKey: "SUPERADMIN", userId: { not: id } },
    });
    await prisma.userRole.deleteMany({ where: { roleKey: "SUPERADMIN", userId: { not: id } } });
    try {
      await expect(deleteUserAccount(prisma, id)).rejects.toBeInstanceOf(LastSuperadminError);
      expect((await prisma.user.findUniqueOrThrow({ where: { id } })).deletedAt).toBeNull();
      const second = await makeUser("super2");
      await prisma.userRole.create({ data: { userId: second, roleKey: "SUPERADMIN" } });
      await expect(deleteUserAccount(prisma, id)).resolves.toBeTruthy();
      await prisma.userRole.deleteMany({ where: { userId: second } });
    } finally {
      if (others.length) await prisma.userRole.createMany({ data: others, skipDuplicates: true });
    }
  });
});

describe("prazos de guarda", () => {
  it("apaga só o que venceu", async () => {
    const id = await makeUser("ret");
    const old = (days: number) => new Date(Date.now() - (days + 1) * 86_400_000);
    await prisma.aiQuery.createMany({
      data: [
        {
          userId: id,
          question: "velha",
          status: "answered",
          createdAt: old(RETENTION_DAYS.aiQueries),
        },
        { userId: id, question: "nova", status: "answered" },
      ],
    });
    await prisma.securityEvent.createMany({
      data: [
        { kind: `${RUN}-sec`, createdAt: old(RETENTION_DAYS.securityEvents) },
        { kind: `${RUN}-sec` },
      ],
    });
    await prisma.notification.createMany({
      data: [
        {
          userId: id,
          channel: "IN_APP",
          title: "lida antiga",
          body: "b",
          dedupeKey: "a",
          readAt: old(RETENTION_DAYS.readNotifications),
        },
        {
          userId: id,
          channel: "IN_APP",
          title: "não lida antiga",
          body: "b",
          dedupeKey: "b",
          createdAt: old(400),
        },
      ],
    });
    await prisma.session.create({
      data: { id: `${id}-vencida`, token: `${id}-vencida`, userId: id, expiresAt: old(1) },
    });

    const r = await purgeExpiredPersonalData(prisma);
    expect(r.aiQueries).toBeGreaterThanOrEqual(1);
    expect(r.expiredSessions).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.aiQuery.findMany({ where: { userId: id }, select: { question: true } }),
    ).toEqual([{ question: "nova" }]);
    expect(await prisma.securityEvent.count({ where: { kind: `${RUN}-sec` } })).toBe(1);
    expect(
      (await prisma.notification.findMany({ where: { userId: id }, select: { title: true } })).map(
        (n) => n.title,
      ),
    ).toEqual(["não lida antiga"]);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(1);
  });
});

describe("pronto para lançar", () => {
  it("configuração de desenvolvimento não passa", () => {
    const checks = environmentLaunchChecks({
      BETTER_AUTH_SECRET: "dev-secret",
      BETTER_AUTH_URL: "http://localhost:3000",
      NODE_ENV: "development",
    });
    const { ready, blocking } = summarizeLaunchChecks(checks);
    expect(ready).toBe(false);
    expect(blocking.map((c) => c.id)).toEqual(["segredo-login", "https", "modo-producao", "email"]);
  });

  it("configuração de produção passa", () => {
    const checks = environmentLaunchChecks({
      BETTER_AUTH_SECRET: "Zk3v9Q2mXo8rT1yLw5nB7cJ0hF4dS6aG+e=",
      BETTER_AUTH_URL: "https://gravatai360.com.br",
      NODE_ENV: "production",
      S3_ENDPOINT: "http://minio:9000",
      S3_ACCESS_KEY: "a",
      S3_SECRET_KEY: "b",
      SMTP_HOST: "smtp.exemplo.test",
    });
    expect(summarizeLaunchChecks(checks)).toMatchObject({ ready: true, warnings: [] });
  });

  it("aponta dado de demonstração e falta de superadministrador com MFA", async () => {
    const rep = await prisma.representative.create({
      data: {
        municipalityId,
        fullName: `Demo ${RUN}`,
        ballotName: `Demo ${RUN}`,
        slug: `demo-${RUN}`,
        origin: "DEMO",
      },
    });
    try {
      const checks = await databaseLaunchChecks(prisma);
      const demo = checks.find((c) => c.id === "sem-dados-de-teste");
      expect(demo?.ok).toBe(false);
      expect(demo?.detail).toContain("representantes");
      expect(checks.map((c) => c.id)).toEqual([
        "sem-dados-de-teste",
        "superadmin",
        "equipe-mfa",
        "representantes",
        "integracao-legislativa",
        "integracao-financeira",
        "integracao-licitacoes",
      ]);
    } finally {
      await prisma.representative.delete({ where: { id: rep.id } });
    }
  });
});
