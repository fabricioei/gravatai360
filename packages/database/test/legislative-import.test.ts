import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseLegislativeImport, type LegislativeImportInput } from "@g360/shared";
import { prisma } from "../src/client";
import { runLegislativeImport, toInstant } from "../src/legislative-import";

// Município isolado só para testes: os dados abaixo são fixtures, nunca publicados.
let municipalityId = "";
const SRC = "https://example.org/fonte-de-teste";

function fixture(overrides: Partial<LegislativeImportInput> = {}): LegislativeImportInput {
  return {
    format: "g360.legislativo/v1",
    source: { description: "Arquivo de teste", url: SRC, retrievedAt: "2026-12-01" },
    parties: [{ acronym: "TST", name: "Partido de Teste" }],
    representatives: [
      {
        fullName: "Pessoa Teste Um",
        ballotName: "Teste Um",
        terms: [
          {
            office: "COUNCILOR",
            party: "TST",
            startDate: "2025-01-01",
            endDate: "2028-12-31",
            isActive: true,
            sourceUrl: SRC,
          },
        ],
        contacts: [
          { channel: "EMAIL", value: "um@example.org", sourceUrl: SRC, verifiedAt: "2026-12-01" },
        ],
        elections: [
          {
            year: 2024,
            office: "COUNCILOR",
            candidateNumber: "99123",
            party: "TST",
            result: "Eleito por quociente partidário",
            votes: 1234,
            tseCandidateId: "210000000001",
            declaredAssetsTotal: "150000.50",
            declaredAssetsCount: 3,
            sourceUrl: SRC,
            votesSourceUrl: SRC,
            assetsSourceUrl: SRC,
          },
        ],
      },
      { fullName: "Pessoa Teste Dois", ballotName: "Teste Dois", slug: "teste-dois" },
    ],
    projects: [
      {
        externalId: "pl-1-2026",
        kind: "PL",
        number: 1,
        year: 2026,
        summary: "Ementa de teste",
        stage: "FILED",
        sourceUrl: SRC,
        authors: [{ name: "Teste Um", representative: "teste-um" }],
        documents: [{ kind: "texto original", title: "Texto", url: `${SRC}/texto.pdf` }],
      },
    ],
    sessions: [
      {
        externalId: "s-1",
        kind: "Ordinária",
        date: "2026-03-10",
        sourceUrl: SRC,
        attendance: [
          { representative: "teste-um", present: true },
          { representative: "teste-dois", present: false, justification: "Licença" },
        ],
      },
    ],
    votes: [
      {
        project: "pl-1-2026",
        session: "s-1",
        representative: "teste-um",
        choice: "YES",
        votedAt: "2026-03-10",
        sourceUrl: SRC,
      },
      {
        project: "pl-1-2026",
        session: "s-1",
        representative: "teste-dois",
        choice: "ABSENT",
        votedAt: "2026-03-10",
        sourceUrl: SRC,
      },
    ],
    ...overrides,
  };
}

function parse(input: LegislativeImportInput) {
  const r = parseLegislativeImport(input);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.data;
}

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-importacao" },
    update: {},
    create: {
      ibgeCode: "9999901",
      name: "Município de Teste",
      slug: "teste-importacao",
      state: "RS",
    },
  });
  municipalityId = m.id;
  // Estado limpo a cada execução
  await prisma.law.deleteMany({ where: { municipalityId } });
  await prisma.decree.deleteMany({ where: { municipalityId } });
  await prisma.legislativeVote.deleteMany({ where: { project: { municipalityId } } });
  await prisma.legislativeProject.deleteMany({ where: { municipalityId } });
  await prisma.legislativeSession.deleteMany({ where: { municipalityId } });
  await prisma.representative.deleteMany({ where: { municipalityId } });
});
afterAll(() => prisma.$disconnect());

describe("importação legislativa", () => {
  it("rejeita fonte sem https, referência duplicada e foto sem origem", () => {
    const bad = parseLegislativeImport({
      ...fixture(),
      source: { description: "x", url: "http://inseguro.example.org", retrievedAt: "2026-12-01" },
    });
    expect(bad.ok).toBe(false);
    const dup = parseLegislativeImport(
      fixture({
        representatives: [
          { fullName: "A", ballotName: "Mesmo Nome" },
          { fullName: "B", ballotName: "Mesmo Nome" },
        ],
      }),
    );
    expect(dup.ok).toBe(false);
    const photo = parseLegislativeImport(
      fixture({
        representatives: [{ fullName: "A", ballotName: "A", photoUrl: `${SRC}/foto.jpg` }],
      }),
    );
    expect(!photo.ok && photo.issues[0]?.message).toMatch(/origem/);
  });

  it("simulação não grava nada", async () => {
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(fixture()),
      dryRun: true,
      actorId: null,
    });
    expect(r.ok).toBe(true);
    expect(r.counts.representatives.created).toBe(2);
    expect(r.counts.votes.created).toBe(2);
    expect(await prisma.representative.count({ where: { municipalityId } })).toBe(0);
  });

  it("aplica, não publica e registra auditoria", async () => {
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(fixture()),
      dryRun: false,
      actorId: null,
    });
    expect(r.ok).toBe(true);
    const reps = await prisma.representative.findMany({ where: { municipalityId } });
    expect(reps).toHaveLength(2);
    expect(reps.every((x) => x.status === "AWAITING_REVIEW" && x.origin === "MANUAL_IMPORT")).toBe(
      true,
    );
    const audit = await prisma.auditLog.findFirst({
      where: { action: "legislative.import", entityId: r.fileHash },
    });
    expect(audit).not.toBeNull();
    const vote = await prisma.legislativeVote.findFirst({
      where: { representative: { slug: "teste-um", municipalityId } },
    });
    // Data sem hora = meio-dia em Brasília (não "volta" um dia)
    expect(vote?.votedAt.toISOString()).toBe(toInstant("2026-03-10").toISOString());
  });

  it("é idempotente: reenviar o mesmo arquivo não altera nada", async () => {
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(fixture()),
      dryRun: false,
      actorId: null,
    });
    for (const c of Object.values(r.counts)) {
      expect(c.created + c.updated).toBe(0);
    }
    expect(await prisma.legislativeVote.count({ where: { project: { municipalityId } } })).toBe(2);
  });

  it("guarda o resultado da eleição e manda para revisão se o TSE retificar", async () => {
    const e = await prisma.representativeElection.findFirstOrThrow({
      where: { representative: { slug: "teste-um", municipalityId } },
    });
    expect(e).toMatchObject({
      year: 2024,
      office: "COUNCILOR",
      turn: 1,
      candidateNumber: "99123",
      partyAcronym: "TST",
      votes: 1234,
      declaredAssetsCount: 3,
    });
    expect(e.declaredAssetsTotal?.toFixed(2)).toBe("150000.50");

    await prisma.representative.update({
      where: { id: e.representativeId },
      data: { status: "PUBLISHED" },
    });
    const f = fixture();
    f.representatives![0]!.elections![0]!.votes = 1240;
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(f),
      dryRun: false,
      actorId: null,
    });
    expect(r.counts.elections).toEqual({ created: 0, updated: 1, unchanged: 0 });
    expect(r.backToReview.map((b) => b.label)).toContain("Teste Um");
    // Volta ao estado do arquivo-base para os testes seguintes.
    await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(fixture()),
      dryRun: false,
      actorId: null,
    });
  });

  it("alteração em registro publicado volta para revisão", async () => {
    await prisma.representative.updateMany({
      where: { municipalityId },
      data: { status: "PUBLISHED" },
    });
    await prisma.legislativeProject.updateMany({
      where: { municipalityId },
      data: { status: "PUBLISHED" },
    });
    const f = fixture();
    f.projects![0]!.stage = "APPROVED";
    f.representatives![0]!.contacts![0]!.verifiedAt = "2026-12-02"; // só reverificação
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(f),
      dryRun: false,
      actorId: null,
    });
    expect(r.counts.projects.updated).toBe(1);
    expect(r.counts.contacts.updated).toBe(1);
    expect(r.backToReview.map((b) => b.type)).toEqual(["project"]);
    const rep = await prisma.representative.findFirst({
      where: { municipalityId, slug: "teste-um" },
    });
    expect(rep?.status).toBe("PUBLISHED");
    const proj = await prisma.legislativeProject.findFirst({ where: { municipalityId } });
    expect(proj).toMatchObject({ status: "AWAITING_REVIEW", stage: "APPROVED", version: 2 });
  });

  it("referência inexistente desfaz o lote inteiro", async () => {
    const before = await prisma.legislativeVote.count({ where: { project: { municipalityId } } });
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(
        fixture({
          sessions: [],
          votes: [
            {
              project: "pl-1-2026",
              representative: "nao-existe",
              choice: "NO",
              votedAt: "2026-04-01",
              sourceUrl: SRC,
            },
          ],
        }),
      ),
      dryRun: false,
      actorId: null,
    });
    expect(r.ok).toBe(false);
    expect(r.issues[0]?.message).toMatch(/nao-existe/);
    expect(await prisma.legislativeVote.count({ where: { project: { municipalityId } } })).toBe(
      before,
    );
  });

  it("aceita o representante pelo nome completo ou parlamentar escrito como slug", async () => {
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(
        fixture({
          representatives: [],
          projects: [],
          sessions: [
            {
              externalId: "s-alias",
              kind: "Ordinária",
              date: "2026-05-05",
              sourceUrl: SRC,
              attendance: [{ representative: "pessoa-teste-dois", present: true }],
            },
          ],
          votes: [
            {
              project: "pl-1-2026",
              session: "s-alias",
              representative: "pessoa-teste-dois",
              choice: "YES",
              votedAt: "2026-05-05",
              sourceUrl: SRC,
            },
          ],
        }),
      ),
      dryRun: false,
      actorId: null,
    });
    expect(r.issues).toEqual([]);
    const vote = await prisma.legislativeVote.findFirstOrThrow({
      where: { session: { externalId: "s-alias", municipalityId } },
      include: { representative: true },
    });
    expect(vote.representative.slug).toBe("teste-dois");
  });

  it("leis e decretos: ligam ao projeto, entram em revisão e voltam à revisão se mudarem", async () => {
    const lawsFile = () =>
      fixture({
        laws: [
          {
            kind: "Lei Ordinária",
            number: 100,
            year: 2026,
            summary: "Lei de teste",
            publishedAt: "2026-04-01",
            effectiveFrom: "2026-04-01",
            project: "pl-1-2026",
            officialUrl: `${SRC}/lei-100.pdf`,
          },
        ],
        decrees: [
          { number: "7.001", year: 2026, summary: "Decreto de teste", officialUrl: `${SRC}/d.pdf` },
        ],
      });
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(lawsFile()),
      dryRun: false,
      actorId: null,
    });
    expect(r.ok).toBe(true);
    expect(r.counts.laws.created).toBe(1);
    expect(r.counts.decrees.created).toBe(1);
    const law = await prisma.law.findFirst({
      where: { municipalityId },
      include: { project: true },
    });
    expect(law).toMatchObject({ status: "AWAITING_REVIEW", origin: "MANUAL_IMPORT" });
    expect(law?.project?.externalId).toBe("pl-1-2026");
    const decree = await prisma.decree.findFirst({ where: { municipalityId } });
    expect(decree).toMatchObject({ status: "AWAITING_REVIEW", number: "7.001" });

    // Reenvio idêntico não altera nada
    const again = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(lawsFile()),
      dryRun: false,
      actorId: null,
    });
    expect(again.counts.laws.unchanged).toBe(1);
    expect(again.counts.decrees.unchanged).toBe(1);

    // Lei publicada que muda (revogação informada) volta para revisão
    await prisma.law.updateMany({ where: { municipalityId }, data: { status: "PUBLISHED" } });
    const f = lawsFile();
    f.laws![0]!.revokedAt = "2026-11-01";
    const changed = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(f),
      dryRun: false,
      actorId: null,
    });
    expect(changed.counts.laws.updated).toBe(1);
    expect(changed.backToReview.map((b) => b.type)).toContain("law");
    expect(await prisma.law.findFirst({ where: { municipalityId } })).toMatchObject({
      status: "AWAITING_REVIEW",
    });
  });

  it("lei apontando para projeto inexistente é recusada", async () => {
    const r = await runLegislativeImport(prisma, {
      municipalityId,
      data: parse(
        fixture({
          laws: [
            {
              kind: "Lei Ordinária",
              number: 101,
              year: 2026,
              summary: "Outra",
              project: "nao-existe",
              officialUrl: `${SRC}/lei-101.pdf`,
            },
          ],
        }),
      ),
      dryRun: false,
      actorId: null,
    });
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => /nao-existe/.test(i.message))).toBe(true);
    expect(await prisma.law.count({ where: { municipalityId, number: 101 } })).toBe(0);
  });
});
