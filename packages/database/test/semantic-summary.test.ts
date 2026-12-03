import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";
import { siteSearch } from "../src/search";
import {
  EMBEDDING_DIMENSIONS,
  embeddingCoverage,
  fuseHits,
  indexEmbeddings,
  pendingEmbeddings,
  semanticSearch,
  type EmbedFn,
} from "../src/semantic";
import { publishedSummary, summaryCandidates, summarySource } from "../src/plain-summary";

// Município, fonte e registros FICTÍCIOS, só no banco de testes. Embeddings falsos e determinísticos:
// cada palavra (sem acento, minúscula) liga uma posição do vetor, então textos com palavras em comum
// ficam próximos. Nenhuma API é chamada.
const MODEL = "fake-bag-of-words";
const words = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .match(/[a-z]{4,}/g) ?? [];
function fakeVector(text: string) {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const w of words(text)) {
    const i = createHash("md5").update(w).digest().readUInt16BE(0) % EMBEDDING_DIMENSIONS;
    v[i] = 1;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}
let embedCalls = 0;
const fakeEmbed: EmbedFn = async (texts) => {
  embedCalls += texts.length;
  return { vectors: texts.map(fakeVector), tokens: texts.length * 10 };
};

let municipalityId = "";
let sourceId = "";
let billId = "";
let hiddenBillId = "";
let contractId = "";

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-semantica" },
    update: {},
    create: {
      ibgeCode: "9999932",
      name: "Município Teste Semântica",
      slug: "teste-semantica",
      state: "RS",
    },
  });
  municipalityId = m.id;
  sourceId = (
    await prisma.publicSource.upsert({
      where: { slug: "teste-semantica-fonte" },
      update: {},
      create: {
        slug: "teste-semantica-fonte",
        name: "Fonte teste",
        publisher: "Teste",
        kind: "OPEN_DATA",
        baseUrl: "https://example.org/",
      },
    })
  ).id;
  await prisma.plainSummary.deleteMany({ where: { municipalityId } });
  await prisma.contract.deleteMany({ where: { municipalityId } });
  await prisma.legislativeProject.deleteMany({ where: { municipalityId } });
  await prisma.$executeRawUnsafe(`DELETE FROM search_embeddings WHERE model = $1`, MODEL);
  const bill = await prisma.legislativeProject.create({
    data: {
      municipalityId,
      externalId: "sem-1",
      kind: "PL",
      number: 77,
      year: 2026,
      summary: "Institui a coleta seletiva de lixo reciclável nos bairros",
      topics: ["meio ambiente"],
      sourceUrl: "https://example.org/pl77",
      contentHash: "h1",
      status: "PUBLISHED",
      origin: "MANUAL_IMPORT",
    },
  });
  billId = bill.id;
  hiddenBillId = (
    await prisma.legislativeProject.create({
      data: {
        municipalityId,
        externalId: "sem-2",
        kind: "PL",
        number: 78,
        year: 2026,
        summary: "Coleta seletiva de lixo reciclável em rascunho não publicado",
        sourceUrl: "https://example.org/pl78",
        contentHash: "h2",
        status: "AWAITING_REVIEW",
        origin: "MANUAL_IMPORT",
      },
    })
  ).id;
  contractId = (
    await prisma.contract.create({
      data: {
        municipalityId,
        sourceId,
        externalId: "sem-c1",
        number: "31/2026",
        object: "Reforma de escola infantil no bairro Centro",
        agency: "Secretaria de Educação",
        value: "20000.00",
        signedAt: new Date("2026-03-10T00:00:00Z"),
        sourceUrl: "https://example.org/c31",
        contentHash: "hc",
        editorial: "PUBLISHED",
        origin: "MANUAL_IMPORT",
      },
    })
  ).id;
});
afterAll(async () => {
  await prisma.$executeRawUnsafe(`DELETE FROM search_embeddings WHERE model = $1`, MODEL);
  await prisma.$disconnect();
});

describe("busca por significado", () => {
  it("indexa só o que é público, uma vez, e reindexa quando o texto muda", async () => {
    const first = await indexEmbeddings(prisma, fakeEmbed, { model: MODEL, limit: 5000 });
    expect(first.indexed).toBe(first.pending);
    expect(first.indexed).toBeGreaterThanOrEqual(2);
    const rows = await prisma.$queryRawUnsafe<{ entityId: string }[]>(
      `SELECT "entityId" FROM search_embeddings WHERE model = $1`,
      MODEL,
    );
    const ids = rows.map((r) => r.entityId);
    expect(ids).toContain(billId);
    expect(ids).toContain(contractId);
    expect(ids).not.toContain(hiddenBillId);

    embedCalls = 0;
    expect(await pendingEmbeddings(prisma, { model: MODEL })).toEqual([]);

    await prisma.contract.update({
      where: { id: contractId },
      data: { object: "Reforma e ampliação de escola infantil no bairro Centro" },
    });
    const pending = await pendingEmbeddings(prisma, { model: MODEL });
    expect(pending.map((p) => p.id)).toEqual([contractId]);
    const again = await indexEmbeddings(prisma, fakeEmbed, { model: MODEL });
    expect(again.indexed).toBe(1);
    expect(embedCalls).toBe(1);

    const cov = await embeddingCoverage(prisma, { model: MODEL });
    for (const c of cov) expect(c.indexed).toBe(c.total);
  });

  it("acha pelo sentido das palavras e respeita município, visibilidade e distância", async () => {
    const q = fakeVector("reciclável coleta seletiva");
    const hits = await semanticSearch(prisma, municipalityId, q, {
      model: MODEL,
      maxDistance: 0.8,
    });
    expect(hits[0]).toMatchObject({ kind: "bill", id: billId, url: `/projetos-de-lei/${billId}` });
    expect(hits.map((h) => h.id)).not.toContain(hiddenBillId);

    // sem nada em comum: corte de distância devolve vazio
    expect(
      await semanticSearch(prisma, municipalityId, fakeVector("viaduto xyzzy"), {
        model: MODEL,
        maxDistance: 0.8,
      }),
    ).toEqual([]);

    // só os tipos pedidos; tipos de cidadãos nunca vêm da busca por significado
    const onlyIdeas = await semanticSearch(prisma, municipalityId, q, {
      model: MODEL,
      kinds: ["idea", "question"],
    });
    expect(onlyIdeas).toEqual([]);

    // outro município não vê
    const other = await prisma.municipality.findFirst({ where: { id: { not: municipalityId } } });
    if (other)
      expect(
        (await semanticSearch(prisma, other.id, q, { model: MODEL, maxDistance: 2 })).map(
          (h) => h.id,
        ),
      ).not.toContain(billId);

    // despublicou: some na hora, mesmo com o índice antigo
    await prisma.legislativeProject.update({ where: { id: billId }, data: { status: "ARCHIVED" } });
    expect(
      (await semanticSearch(prisma, municipalityId, q, { model: MODEL, maxDistance: 0.8 })).map(
        (h) => h.id,
      ),
    ).not.toContain(billId);
    await prisma.legislativeProject.update({
      where: { id: billId },
      data: { status: "PUBLISHED" },
    });
  });

  it("busca textual continua igual com os blocos reorganizados", async () => {
    const hits = await siteSearch(prisma, municipalityId, "coleta seletiva");
    expect(hits.map((h) => h.id)).toEqual([billId]);
    expect(
      await siteSearch(prisma, municipalityId, "escola", { kinds: ["contract"] }),
    ).toHaveLength(1);
  });

  it("junta as listas por posição (RRF), sem repetir", () => {
    const h = (id: string) => ({
      kind: "bill" as const,
      id,
      title: id,
      snippet: "",
      url: `/${id}`,
      date: null,
      rank: 0,
    });
    const fused = fuseHits([
      [h("a"), h("b")],
      [h("c"), h("a")],
    ]);
    expect(fused.map((f) => f.id)).toEqual(["a", "c", "b"]);
  });
});

describe("resumo em linguagem simples", () => {
  it("monta o texto oficial com valores e datas formatados", async () => {
    const src = await summarySource(prisma, "contract", contractId);
    expect(src!.text).toContain("Valor: R$ 20.000,00");
    expect(src!.text).toContain("Assinado em: 10/03/2026");
    expect(src!.url).toBe(`/contratos/${contractId}`);
    expect(await summarySource(prisma, "bill", hiddenBillId)).toBeNull();
  });

  it("só aparece publicado e enquanto o texto oficial for o mesmo", async () => {
    expect(await summaryCandidates(prisma, municipalityId, "contract")).toEqual([contractId]);
    const src = (await summarySource(prisma, "contract", contractId))!;
    await prisma.plainSummary.create({
      data: {
        municipalityId,
        kind: "contract",
        entityId: contractId,
        text: "A prefeitura contratou a reforma de uma escola.",
        sourceText: src.text,
        sourceHash: src.hash,
      },
    });
    expect(await summaryCandidates(prisma, municipalityId, "contract")).toEqual([]);
    expect(await publishedSummary(prisma, "contract", contractId)).toBeNull();
    await prisma.plainSummary.update({
      where: { kind_entityId: { kind: "contract", entityId: contractId } },
      data: { status: "PUBLISHED", reviewedAt: new Date() },
    });
    expect((await publishedSummary(prisma, "contract", contractId))?.text).toMatch(/reforma/);
    await prisma.contract.update({ where: { id: contractId }, data: { value: "21000.00" } });
    expect(await publishedSummary(prisma, "contract", contractId)).toBeNull();
  });

  it("o que muda para você: só para tipos que mudam regras", async () => {
    const req = await prisma.legislativeProject.create({
      data: {
        municipalityId,
        externalId: "sem-req",
        kind: "Requerimento",
        number: 1150,
        year: 2026,
        summary: "Requer a inclusão do PL 77/2026 na pauta",
        sourceUrl: "https://example.org/req1150",
        contentHash: "h3",
        status: "PUBLISHED",
        origin: "MANUAL_IMPORT",
      },
    });
    const ids = await summaryCandidates(prisma, municipalityId, "billImpact");
    expect(ids).toContain(billId);
    expect(ids).not.toContain(req.id);
    expect(await summarySource(prisma, "billImpact", req.id)).toBeNull();
    const src = (await summarySource(prisma, "billImpact", billId))!;
    expect(src.text).toContain("Ementa: Institui a coleta seletiva");
    expect(src.url).toBe(`/projetos-de-lei/${billId}`);
    // O resumo comum e o "o que muda" são registros separados do mesmo projeto.
    await prisma.plainSummary.create({
      data: {
        municipalityId,
        kind: "billImpact",
        entityId: billId,
        text: "Se virar lei, os bairros terão coleta seletiva.",
        sourceText: src.text,
        sourceHash: src.hash,
        status: "PUBLISHED",
      },
    });
    expect(await summaryCandidates(prisma, municipalityId, "billImpact")).not.toContain(billId);
    expect(await summaryCandidates(prisma, municipalityId, "bill")).toContain(billId);
    expect((await publishedSummary(prisma, "billImpact", billId))?.text).toMatch(/coleta/);
  });
});
