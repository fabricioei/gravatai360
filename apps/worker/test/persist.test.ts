import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@g360/database";
import { upsertSourceDocument } from "../src/persist";

let sourceId: string;

beforeAll(async () => {
  const s = await prisma.publicSource.upsert({
    where: { slug: "teste-integridade" },
    update: {},
    create: {
      slug: "teste-integridade",
      name: "Fonte de teste",
      publisher: "Teste",
      kind: "MANUAL",
      baseUrl: "https://example.invalid/",
    },
  });
  sourceId = s.id;
  await prisma.sourceDocument.deleteMany({ where: { sourceId } });
});

afterAll(async () => {
  await prisma.sourceDocument.deleteMany({ where: { sourceId } });
  await prisma.$disconnect();
});

describe("integridade e versionamento de documentos", () => {
  const rec = {
    externalId: "DOC-1",
    url: "https://example.invalid/doc/1",
    title: "Documento 1",
    data: { a: 1, b: "x" },
  };

  it("cria na primeira coleta", async () => {
    expect(await upsertSourceDocument(sourceId, rec)).toBe("created");
  });

  it("é idempotente quando o conteúdo não muda (mesmo com chaves reordenadas)", async () => {
    expect(await upsertSourceDocument(sourceId, { ...rec, data: { b: "x", a: 1 } })).toBe(
      "unchanged",
    );
    const versions = await prisma.documentVersion.count({
      where: { document: { sourceId, externalId: "DOC-1" } },
    });
    expect(versions).toBe(1);
  });

  it("preserva a versão anterior quando a origem muda e volta para validação", async () => {
    expect(await upsertSourceDocument(sourceId, { ...rec, data: { a: 2, b: "x" } })).toBe(
      "updated",
    );
    const doc = await prisma.sourceDocument.findUniqueOrThrow({
      where: { sourceId_externalId: { sourceId, externalId: "DOC-1" } },
      include: { versions: { orderBy: { version: "asc" } } },
    });
    expect(doc.currentVersion).toBe(2);
    expect(doc.status).toBe("VALIDATING");
    expect(doc.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(doc.versions[0]!.rawData).toEqual({ a: 1, b: "x" });
  });

  it("coletas concorrentes do mesmo registro não duplicam", async () => {
    const r2 = { ...rec, externalId: "DOC-2" };
    const results = await Promise.allSettled([
      upsertSourceDocument(sourceId, r2),
      upsertSourceDocument(sourceId, r2),
    ]);
    const count = await prisma.sourceDocument.count({ where: { sourceId, externalId: "DOC-2" } });
    expect(count).toBe(1);
    // As duas terminam sem erro: a perdedora da corrida repete e encontra o documento.
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
  });
});
