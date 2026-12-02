import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";

afterAll(() => prisma.$disconnect());

describe("integridade no banco", () => {
  it("extensões PostGIS e pgvector instaladas", async () => {
    const rows = await prisma.$queryRaw<
      { extname: string }[]
    >`SELECT extname FROM pg_extension WHERE extname IN ('postgis','vector','pg_trgm','unaccent') ORDER BY extname`;
    expect(rows.map((r) => r.extname)).toEqual(["pg_trgm", "postgis", "unaccent", "vector"]);
  });

  it("audit_logs é somente inserção", async () => {
    const log = await prisma.auditLog.create({
      data: { action: "test.insert", entityType: "test" },
    });
    await expect(
      prisma.auditLog.update({ where: { id: log.id }, data: { action: "x" } }),
    ).rejects.toThrow();
    await expect(prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow();
  });

  it("valores monetários usam NUMERIC exato", async () => {
    const r = await prisma.$queryRaw<{ data_type: string; numeric_scale: number }[]>`
      SELECT data_type, numeric_scale FROM information_schema.columns WHERE table_name = 'contracts' AND column_name = 'value'`;
    expect(r[0]).toMatchObject({ data_type: "numeric", numeric_scale: 2 });
  });

  it("impede valor de contrato negativo", async () => {
    await expect(
      prisma.$executeRaw`INSERT INTO contracts (id, "municipalityId", "sourceId", "externalId", number, object, value, "sourceUrl", "contentHash") VALUES ('neg', 'm', 's', 'e', '1', 'o', -1, 'u', 'h')`,
    ).rejects.toThrow();
  });

  it("documento coletado é único por fonte + id externo (deduplicação)", async () => {
    const s = await prisma.publicSource.upsert({
      where: { slug: "teste-constraints" },
      update: {},
      create: {
        slug: "teste-constraints",
        name: "t",
        publisher: "t",
        kind: "MANUAL",
        baseUrl: "https://example.invalid/",
      },
    });
    await prisma.sourceDocument.deleteMany({ where: { sourceId: s.id } });
    const data = {
      sourceId: s.id,
      externalId: "X",
      title: "t",
      url: "https://example.invalid/x",
      contentHash: "h",
    };
    await prisma.sourceDocument.create({ data });
    await expect(prisma.sourceDocument.create({ data })).rejects.toThrow();
    await prisma.sourceDocument.deleteMany({ where: { sourceId: s.id } });
  });

  it("embedding com dimensão 1024 aceita busca por similaridade", async () => {
    const r = await prisma.$queryRaw<
      { d: number }[]
    >`SELECT ('[' || array_to_string(array_fill(0.1::float, ARRAY[1024]), ',') || ']')::vector(1024) <=> ('[' || array_to_string(array_fill(0.1::float, ARRAY[1024]), ',') || ']')::vector(1024) AS d`;
    expect(Number(r[0]!.d)).toBeCloseTo(0, 6);
  });
});
