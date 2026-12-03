import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@g360/database";
import { applyTsePhotos, TSE_PHOTO_SIDE } from "../src/tse-photos";

// Município e representantes FICTÍCIOS; as "fotos" são imagens geradas no teste.
const SLUG = "teste-fotos-tse";
const SRC = "https://example.org/tse/fotos";
let dir = "";
const stored = new Map<string, Buffer>();
const store = { put: async (key: string, body: Buffer) => void stored.set(key, body) };
const input = () => ({ dir, sourceUrl: SRC, year: 2024, municipalitySlug: SLUG });

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: SLUG },
    update: {},
    create: { ibgeCode: "9999955", name: "Município Teste Fotos", slug: SLUG, state: "RS" },
  });
  await prisma.representative.deleteMany({ where: { municipalityId: m.id } });
  const mk = (
    slug: string,
    status: "PUBLISHED" | "AWAITING_REVIEW",
    tseCandidateId: string | null,
  ) =>
    prisma.representative.create({
      data: {
        municipalityId: m.id,
        slug,
        fullName: `Pessoa ${slug}`,
        ballotName: `Teste ${slug}`,
        status,
        elections: {
          create: {
            year: 2024,
            office: "COUNCILOR",
            result: "Eleito",
            tseCandidateId,
            sourceUrl: "https://example.org/tse",
          },
        },
      },
    });
  await mk("publicada", "PUBLISHED", "210000000001");
  await mk("em-revisao", "AWAITING_REVIEW", "210000000002");
  await mk("sem-arquivo", "PUBLISHED", "210000000003");
  await mk("ilegivel", "PUBLISHED", "210000000004");
  await mk("sem-numero", "PUBLISHED", null);
  dir = await mkdtemp(path.join(tmpdir(), "g360-fotos-"));
  const jpeg = (color: string) =>
    sharp({ create: { width: 1200, height: 1600, channels: 3, background: color } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: "metadado que deve sumir" } } })
      .toBuffer();
  await writeFile(path.join(dir, "FRS210000000001_div.jpg"), await jpeg("#336699"));
  await writeFile(path.join(dir, "FRS210000000002_div.jpg"), await jpeg("#996633"));
  await writeFile(path.join(dir, "FRS210000000004_div.jpg"), Buffer.from("não é imagem"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  await prisma.$disconnect();
});

const rep = (slug: string) =>
  prisma.representative.findFirstOrThrow({ where: { slug, municipality: { slug: SLUG } } });

describe("fotos oficiais do TSE", () => {
  it("simulação não grava nada", async () => {
    const r = await applyTsePhotos(prisma, store, { ...input(), dryRun: true });
    expect(r.applied).toHaveLength(2);
    expect(stored.size).toBe(0);
    expect((await rep("publicada")).photoUrl).toBeNull();
  });

  it("grava em WebP sem metadados, registra a origem e devolve o publicado para revisão", async () => {
    const r = await applyTsePhotos(prisma, store, input());
    expect(r.applied.map((a) => [a.ballotName, a.backToReview])).toEqual([
      ["Teste em-revisao", false],
      ["Teste publicada", true],
    ]);
    expect(r.missing).toEqual(["Teste sem-arquivo"]);
    expect(r.failed.map((f) => f.ballotName)).toEqual(["Teste ilegivel"]);

    const pub = await rep("publicada");
    expect(pub.status).toBe("AWAITING_REVIEW");
    expect(pub.photoSourceUrl).toBe(SRC);
    expect(pub.photoUrl).toMatch(/^\/api\/fotos\/representantes\/[a-f0-9]{32}\.webp$/);
    const body = stored.get(pub.photoUrl!.replace("/api/fotos/", ""))!;
    const meta = await sharp(body).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.max(meta.width!, meta.height!)).toBe(TSE_PHOTO_SIDE);
    expect(meta.exif).toBeUndefined();

    // Quem não tem arquivo, tem arquivo ilegível ou não tem número do TSE fica como estava.
    for (const slug of ["sem-arquivo", "ilegivel", "sem-numero"]) {
      const x = await rep(slug);
      expect([x.photoUrl, x.status]).toEqual([null, "PUBLISHED"]);
    }
  });

  it("rodar de novo não muda nada", async () => {
    const before = stored.size;
    const r = await applyTsePhotos(prisma, store, input());
    expect(r.applied).toEqual([]);
    expect(r.unchanged).toEqual(["Teste em-revisao", "Teste publicada"]);
    expect(stored.size).toBe(before);
  });
});
