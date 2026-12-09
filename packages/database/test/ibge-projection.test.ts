import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { IbgeSeriesDocument } from "@g360/collectors";
import { prisma } from "../src/client";
import { projectIbgeSeries } from "../src/ibge-projection";

// Município isolado. Série fictícia no formato do coletor ibge.agregados.
let municipalityId = "";

const doc = (valores: Record<string, number>): IbgeSeriesDocument => ({
  key: "ibge.populacao.estimativa",
  label: "População residente estimada",
  unit: "pessoas",
  tabela: 6579,
  variavel: 9324,
  variavelNome: "População residente estimada",
  unidadeFonte: "Pessoas",
  localidade: "Cidade Teste (RS)",
  valores,
});

const input = (d: unknown) => ({
  municipalityId,
  sourceId: "fonte-teste",
  externalId: "ibge:9999943:6579:9324",
  url: "https://example.org/ibge",
  data: d,
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-ibge" },
    update: {},
    create: { ibgeCode: "9999943", name: "Município Teste IBGE", slug: "teste-ibge", state: "RS" },
  });
  municipalityId = m.id;
  await prisma.indicator.deleteMany({ where: { municipalityId } });
});

afterAll(async () => {
  await prisma.indicator.deleteMany({ where: { municipalityId } });
  await prisma.$disconnect();
});

describe("projeção das séries do IBGE", () => {
  it("cria um indicador publicado por ano", async () => {
    expect(
      (await projectIbgeSeries(prisma, input(doc({ "2024": 100, "2025": 110 })))).outcome,
    ).toBe("created");
    const rows = await prisma.indicator.findMany({
      where: { municipalityId },
      orderBy: { periodStart: "asc" },
    });
    expect(rows.map((r) => Number(r.value))).toEqual([100, 110]);
    expect(rows[0]).toMatchObject({ status: "PUBLISHED", origin: "AUTOMATED", unit: "pessoas" });
  });

  it("não muda nada quando a série é a mesma", async () => {
    const r = await projectIbgeSeries(prisma, input(doc({ "2024": 100, "2025": 110 })));
    expect(r.outcome).toBe("unchanged");
  });

  it("atualiza valor revisado e não republica indicador arquivado", async () => {
    await prisma.indicator.updateMany({
      where: { municipalityId, periodStart: new Date("2024-01-01T00:00:00Z") },
      data: { status: "ARCHIVED" },
    });
    const r = await projectIbgeSeries(prisma, input(doc({ "2024": 101, "2025": 110 })));
    expect(r.outcome).toBe("updated");
    const y2024 = await prisma.indicator.findFirstOrThrow({
      where: { municipalityId, periodStart: new Date("2024-01-01T00:00:00Z") },
    });
    expect(Number(y2024.value)).toBe(101);
    expect(y2024.status).toBe("ARCHIVED");
  });

  it("ignora formato inesperado", async () => {
    expect((await projectIbgeSeries(prisma, input({ key: "x" }))).outcome).toBe("skipped");
  });
});
