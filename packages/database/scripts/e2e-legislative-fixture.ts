/**
 * Dados FICTÍCIOS para os testes E2E das páginas legislativas.
 * Só roda contra um banco cujo nome termina em "_test" — nunca em desenvolvimento ou produção.
 * Passa pelo mesmo motor da importação manual e depois publica, como faria um editor.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseLegislativeImport } from "@g360/shared";
import { createPrismaClient } from "../src/client";
import { runLegislativeImport } from "../src/legislative-import";

const url = process.env.DATABASE_URL ?? "";
const dbName = new URL(url).pathname.replace(/^\//, "");
if (!dbName.endsWith("_test")) {
  console.error(`Recusado: "${dbName}" não é um banco de testes (_test).`);
  process.exit(1);
}

const prisma = createPrismaClient(url);
const SRC = "https://example.org/e2e";
const m = await prisma.municipality.findUniqueOrThrow({ where: { slug: "gravatai" } });

// Estado limpo (participação referencia representantes e projetos)
await prisma.representativeResponse.deleteMany({});
await prisma.citizenQuestion.deleteMany({ where: { municipalityId: m.id } });
await prisma.publicConsultation.deleteMany({});
await prisma.citizenIdea.deleteMany({ where: { municipalityId: m.id } });
await prisma.reportSupport.deleteMany({});
await prisma.citizenReport.deleteMany({ where: { municipalityId: m.id } });
await prisma.comment.deleteMany({});
await prisma.moderationItem.deleteMany({});
await prisma.notification.deleteMany({});
await prisma.follow.deleteMany({ where: { targetType: { in: ["REPRESENTATIVE", "BILL"] } } });
await prisma.law.deleteMany({ where: { municipalityId: m.id } });
await prisma.decree.deleteMany({ where: { municipalityId: m.id } });
await prisma.legislativeVote.deleteMany({ where: { project: { municipalityId: m.id } } });
await prisma.legislativeProject.deleteMany({ where: { municipalityId: m.id } });
await prisma.legislativeSession.deleteMany({ where: { municipalityId: m.id } });
await prisma.representative.deleteMany({ where: { municipalityId: m.id } });

const parsed = parseLegislativeImport({
  format: "g360.legislativo/v1",
  source: { description: "Fixture E2E (fictícia)", url: SRC, retrievedAt: "2026-12-01" },
  parties: [
    { acronym: "PFA", name: "Partido Fictício A" },
    { acronym: "PFB", name: "Partido Fictício B" },
  ],
  representatives: [
    {
      slug: "vereadora-teste-alfa",
      fullName: "Alfa da Silva Teste",
      ballotName: "Vereadora Teste Alfa",
      terms: [
        {
          office: "COUNCILOR",
          party: "PFA",
          startDate: "2025-01-01",
          endDate: "2028-12-31",
          isActive: true,
          sourceUrl: SRC,
        },
      ],
      contacts: [
        { channel: "EMAIL", value: "alfa@example.org", sourceUrl: SRC, verifiedAt: "2026-11-30" },
      ],
      elections: [
        {
          year: 2024,
          office: "COUNCILOR",
          candidateNumber: "90111",
          party: "PFA",
          result: "Eleito por quociente partidário",
          votes: 1500,
          declaredAssetsTotal: "120000.00",
          declaredAssetsCount: 2,
          sourceUrl: SRC,
          votesSourceUrl: SRC,
          assetsSourceUrl: SRC,
        },
      ],
    },
    {
      slug: "vereador-teste-beta",
      fullName: "Beta Souza Teste",
      ballotName: "Vereador Teste Beta",
      terms: [
        {
          office: "COUNCILOR",
          party: "PFB",
          startDate: "2025-01-01",
          endDate: "2028-12-31",
          isActive: true,
          sourceUrl: SRC,
        },
      ],
      elections: [
        {
          year: 2024,
          office: "COUNCILOR",
          candidateNumber: "90222",
          party: "PFB",
          result: "Eleito por Média",
          votes: 2300,
          sourceUrl: SRC,
          votesSourceUrl: SRC,
        },
      ],
    },
    {
      // Mandato encerrado: não entra nas listas de em exercício. Usado no teste da apresentação.
      slug: "ex-vereador-teste-gama",
      fullName: "Gama Pereira Teste",
      ballotName: "Ex-vereador Teste Gama",
      terms: [
        {
          office: "COUNCILOR",
          party: "PFA",
          startDate: "2021-01-01",
          endDate: "2024-12-31",
          isActive: false,
          sourceUrl: SRC,
        },
      ],
    },
  ],
  projects: [
    {
      externalId: "e2e-pl-10-2026",
      kind: "PL",
      number: 10,
      year: 2026,
      summary: "Projeto fictício de teste sobre iluminação de praças",
      stage: "APPROVED",
      filedAt: "2026-02-02",
      topics: ["Iluminação"],
      sourceUrl: SRC,
      authors: [{ name: "Vereadora Teste Alfa", representative: "vereadora-teste-alfa" }],
      documents: [{ kind: "texto original", title: "Texto do projeto", url: `${SRC}/pl10.pdf` }],
    },
    {
      // Matéria que não muda regras e cita o PL 10/2026: a página explica o tipo e liga ao projeto.
      externalId: "e2e-req-11-2026",
      kind: "Requerimento",
      number: 11,
      year: 2026,
      summary: "Requerimento fictício de teste pedindo a votação do PL nº 10/2026",
      stage: "APPROVED",
      filedAt: "2026-02-03",
      sourceUrl: SRC,
      authors: [{ name: "Vereadora Teste Alfa", representative: "vereadora-teste-alfa" }],
    },
  ],
  sessions: [
    {
      externalId: "e2e-s-1",
      kind: "Ordinária",
      number: "1",
      date: "2026-03-10",
      sourceUrl: SRC,
      attendance: [
        { representative: "vereadora-teste-alfa", present: true },
        { representative: "vereador-teste-beta", present: true },
      ],
    },
    {
      externalId: "e2e-s-2",
      kind: "Ordinária",
      number: "2",
      date: "2026-03-17",
      sourceUrl: `${SRC}/sessao-2`,
      attendance: [
        {
          representative: "vereadora-teste-alfa",
          present: false,
          justification: "Ausência justificada",
        },
        { representative: "vereador-teste-beta", present: false },
      ],
    },
  ],
  votes: [
    {
      project: "e2e-pl-10-2026",
      session: "e2e-s-1",
      representative: "vereadora-teste-alfa",
      choice: "YES",
      result: "Aprovado",
      votedAt: "2026-03-10",
      sourceUrl: SRC,
    },
    {
      project: "e2e-pl-10-2026",
      session: "e2e-s-1",
      representative: "vereador-teste-beta",
      choice: "NO",
      result: "Aprovado",
      votedAt: "2026-03-10",
      sourceUrl: SRC,
    },
  ],
  laws: [
    {
      kind: "Lei Ordinária",
      number: 9001,
      year: 2026,
      summary: "Lei fictícia de teste sobre iluminação de praças",
      sanctionedAt: "2026-03-20",
      publishedAt: "2026-03-21",
      effectiveFrom: "2026-03-21",
      project: "e2e-pl-10-2026",
      officialUrl: `${SRC}/lei-9001.pdf`,
    },
    {
      kind: "Lei Complementar",
      number: 501,
      year: 2020,
      summary: "Lei complementar fictícia já revogada",
      publishedAt: "2020-05-10",
      effectiveFrom: "2020-05-10",
      revokedAt: "2024-01-01",
      officialUrl: `${SRC}/lc-501.pdf`,
    },
    {
      kind: "Lei Ordinária",
      number: 9002,
      year: 2026,
      summary: "Lei fictícia ainda em revisão (não deve aparecer)",
      officialUrl: `${SRC}/lei-9002.pdf`,
    },
  ],
  decrees: [
    {
      number: "8.123",
      year: 2026,
      summary: "Decreto fictício de teste sobre horário de atendimento",
      publishedAt: "2026-04-02",
      officialUrl: `${SRC}/decreto-8123.pdf`,
    },
  ],
});
if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
const r = await runLegislativeImport(prisma, {
  municipalityId: m.id,
  data: parsed.data,
  dryRun: false,
  actorId: null,
});
if (!r.ok) throw new Error(JSON.stringify(r.issues));
await prisma.representative.updateMany({
  where: { municipalityId: m.id },
  data: { status: "PUBLISHED" },
});
await prisma.legislativeProject.updateMany({
  where: { municipalityId: m.id },
  data: { status: "PUBLISHED" },
});
await prisma.law.updateMany({
  where: { municipalityId: m.id, number: { not: 9002 } },
  data: { status: "PUBLISHED" },
});
await prisma.decree.updateMany({ where: { municipalityId: m.id }, data: { status: "PUBLISHED" } });
// Foto oficial fictícia (imagem de 2 × 2 pixels) na pasta local que o site usa nos testes, como o
// `pnpm tse:fotos` grava: a chave é o caminho servido por /api/fotos.
const photoKey = "representantes/00000000000000000000000000e2e001.webp";
const uploads = path.resolve(import.meta.dirname, "../../../apps/web/.uploads");
mkdirSync(path.join(uploads, "representantes"), { recursive: true });
writeFileSync(
  path.join(uploads, photoKey),
  Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAUAAAAdQ0mpWtv+BiOh/AAA=", "base64"),
);
await prisma.representative.updateMany({
  where: { municipalityId: m.id, slug: "vereadora-teste-alfa" },
  data: { photoUrl: `/api/fotos/${photoKey}`, photoSourceUrl: `${SRC}/fotos` },
});
console.warn("Fixture legislativa E2E aplicada e publicada.");
await prisma.$disconnect();
