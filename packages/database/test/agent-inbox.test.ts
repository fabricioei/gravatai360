import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";
import {
  closeSubmission,
  noteSlug,
  publishNote,
  receiveSubmission,
  withdrawNote,
  type InboxItem,
} from "../src/agent-inbox";

// Município e itens FICTÍCIOS, só no banco de testes.
let municipalityId = "";
const note = (over: Partial<InboxItem> = {}): InboxItem => ({
  externalId: "n1",
  type: "note",
  topic: "camara",
  title: "Câmara aprova mudança no horário da feira",
  summary: "Texto próprio do agente sobre a sessão, sem copiar a fonte.",
  sourceUrl: "https://www.exemplo.gov.br/sessao/1",
  sourceName: "Câmara",
  sourceKind: "official",
  occurredAt: new Date("2026-12-02T15:00:00Z"),
  excerpts: ["Trecho da fonte para conferência."],
  ...over,
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-caixa-agentes" },
    update: {},
    create: {
      ibgeCode: "9999904",
      name: "Município de Teste",
      slug: "teste-caixa-agentes",
      state: "RS",
    },
  });
  municipalityId = m.id;
  await prisma.agentSubmission.deleteMany({ where: { municipalityId } });
  await prisma.newsArticle.deleteMany({ where: { municipalityId } });
});
afterAll(() => prisma.$disconnect());

describe("caixa de entrada do OpenBot", () => {
  it("recebe, atualiza enquanto pendente e não duplica a mesma fonte", async () => {
    expect(await receiveSubmission(prisma, municipalityId, "camara", note())).toBe("recebido");
    expect(
      await receiveSubmission(
        prisma,
        municipalityId,
        "camara",
        note({ title: "Título corrigido pelo agente" }),
      ),
    ).toBe("atualizado");
    // outro agente, mesma matéria
    expect(
      await receiveSubmission(prisma, municipalityId, "noticias", note({ externalId: "x9" })),
    ).toBe("duplicado");
    const s = await prisma.agentSubmission.findUniqueOrThrow({
      where: { agent_externalId: { agent: "camara", externalId: "n1" } },
    });
    expect(s.title).toBe("Título corrigido pelo agente");
    expect(s.status).toBe("pending");
  });

  it("publica nota revisada como notícia marcada como IA e não aceita reenvio depois", async () => {
    const s = await prisma.agentSubmission.findUniqueOrThrow({
      where: { agent_externalId: { agent: "camara", externalId: "n1" } },
    });
    const r = await publishNote(prisma, s.id, "revisor-teste", {
      title: "Título aprovado",
      summary: "Resumo aprovado pela pessoa que revisou.",
    });
    const a = await prisma.newsArticle.findUniqueOrThrow({ where: { id: r.articleId } });
    expect(a).toMatchObject({
      status: "PUBLISHED",
      aiGenerated: true,
      reviewedBy: "revisor-teste",
      kind: "official_document",
      slug: noteSlug("Título aprovado", s.id),
    });
    expect(await receiveSubmission(prisma, municipalityId, "camara", note())).toBe("duplicado");
    await expect(publishNote(prisma, s.id, "r", { title: "a", summary: "b" })).rejects.toThrow();

    await withdrawNote(prisma, s.id, "revisor-teste", "Fonte corrigida");
    const after = await prisma.newsArticle.findUniqueOrThrow({ where: { id: r.articleId } });
    expect(after.status).toBe("ARCHIVED");
  });

  it("sugestão é tratada ou recusada, uma vez só", async () => {
    await receiveSubmission(
      prisma,
      municipalityId,
      "camara",
      note({
        externalId: "s1",
        type: "suggestion",
        sourceUrl: "https://www.exemplo.gov.br/projeto/9",
        suggestion: "Atualizar a situação do projeto.",
        reference: { tipo: "projeto", numero: "9", ano: 2026 },
      }),
    );
    const s = await prisma.agentSubmission.findUniqueOrThrow({
      where: { agent_externalId: { agent: "camara", externalId: "s1" } },
    });
    await expect(publishNote(prisma, s.id, "r", { title: "a", summary: "b" })).rejects.toThrow();
    await closeSubmission(prisma, s.id, "revisor-teste", "resolved", "Atualizado na importação");
    await expect(closeSubmission(prisma, s.id, "revisor-teste", "rejected")).rejects.toThrow();
    const done = await prisma.agentSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(done).toMatchObject({ status: "resolved", reviewNote: "Atualizado na importação" });
  });
});
