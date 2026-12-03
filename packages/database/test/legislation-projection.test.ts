import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CesproNorm } from "@g360/collectors";
import { prisma } from "../src/client";
import { decreeNumberVariants, projectLegislationDocument } from "../src/legislation-projection";

// Município isolado. Normas fictícias no formato do coletor cespro.legislacao.
let municipalityId = "";
const SOURCE = "https://example.org/legislacao";

const norm = (over: Partial<CesproNorm> = {}): CesproNorm => ({
  id: "20209001",
  cdTipo: 23490,
  group: "law",
  kind: "Lei Ordinária",
  numberText: "9.001",
  number: 9001,
  year: 2020,
  date: "2020-12-17",
  title: "LEI MUNICIPAL Nº 9.001, DE 17/12/2020",
  summary: "INSTITUI O DIA MUNICIPAL DE TESTE.",
  status: "EM VIGOR",
  statusNote: null,
  url: `${SOURCE}/visualizarDiploma.php?cdMunicipio=1&cdDiploma=20209001`,
  ...over,
});

const input = (n: CesproNorm) => ({
  municipalityId,
  sourceId: "fonte-teste",
  externalId: `cespro:1:${n.id}`,
  url: n.url,
  data: n,
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-legislacao" },
    update: {},
    create: {
      ibgeCode: "9999942",
      name: "Município Teste Legislação",
      slug: "teste-legislacao",
      state: "RS",
    },
  });
  municipalityId = m.id;
  await prisma.law.deleteMany({ where: { municipalityId } });
  await prisma.decree.deleteMany({ where: { municipalityId } });
});

afterAll(async () => {
  await prisma.law.deleteMany({ where: { municipalityId } });
  await prisma.decree.deleteMany({ where: { municipalityId } });
  await prisma.$disconnect();
});

describe("projeção das normas do Portal de Legislação", () => {
  it("variações do número do decreto", () => {
    expect(decreeNumberVariants("24.796")).toEqual(["24.796", "24796"]);
    expect(decreeNumberVariants("004")).toEqual(["004", "4"]);
  });

  it("cria a lei publicada, com situação e data da fonte", async () => {
    const r = await projectLegislationDocument(prisma, input(norm()));
    expect(r.outcome).toBe("created");
    const law = await prisma.law.findFirstOrThrow({ where: { municipalityId, number: 9001 } });
    expect(law).toMatchObject({
      kind: "Lei Ordinária",
      year: 2020,
      status: "PUBLISHED",
      origin: "AUTOMATED",
      sourceStatus: "EM VIGOR",
      externalId: "cespro:1:20209001",
    });
    expect(law.sanctionedAt?.toISOString().slice(0, 10)).toBe("2020-12-17");
    expect((await projectLegislationDocument(prisma, input(norm()))).outcome).toBe("unchanged");
  });

  it("revogação na fonte atualiza a situação e mantém o que o editor decidiu", async () => {
    await prisma.law.updateMany({
      where: { municipalityId, number: 9001 },
      data: { status: "ARCHIVED", effectiveFrom: new Date("2021-01-01T00:00:00Z") },
    });
    const r = await projectLegislationDocument(
      prisma,
      input(
        norm({
          status: "REVOGADA",
          statusNote: "Revogada pela Lei Municipal nº 9.100, de 01.02.2022",
        }),
      ),
    );
    expect(r.outcome).toBe("updated");
    const law = await prisma.law.findFirstOrThrow({ where: { municipalityId, number: 9001 } });
    expect(law.status).toBe("ARCHIVED");
    expect(law.effectiveFrom?.toISOString().slice(0, 10)).toBe("2021-01-01");
    expect(law.sourceStatus).toBe("REVOGADA");
    expect(law.sourceStatusNote).toContain("9.100");
  });

  it("completa decreto importado à mão sem trocar o link do editor", async () => {
    await prisma.decree.create({
      data: {
        municipalityId,
        number: "24796",
        year: 2026,
        summary: "Ementa importada",
        officialUrl: "https://example.org/diario-oficial",
        contentHash: "manual",
        status: "AWAITING_REVIEW",
        origin: "MANUAL_IMPORT",
      },
    });
    const r = await projectLegislationDocument(
      prisma,
      input(
        norm({
          id: "202624796",
          cdTipo: 23500,
          group: "decree",
          kind: "Decreto",
          numberText: "24.796",
          number: 24796,
          year: 2026,
          date: "2026-12-02",
          summary: "NOMEIA MEMBROS DO CONSELHO.",
        }),
      ),
    );
    expect(r.outcome).toBe("updated");
    const all = await prisma.decree.findMany({ where: { municipalityId } });
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      number: "24796",
      officialUrl: "https://example.org/diario-oficial",
      status: "AWAITING_REVIEW",
      sourceStatus: "EM VIGOR",
      summary: "NOMEIA MEMBROS DO CONSELHO.",
    });
    expect(all[0]!.signedAt?.toISOString().slice(0, 10)).toBe("2026-12-02");
  });

  it("ignora registro em formato inesperado", async () => {
    const r = await projectLegislationDocument(prisma, {
      ...input(norm()),
      data: { group: "law" },
    });
    expect(r.outcome).toBe("skipped");
  });
});
