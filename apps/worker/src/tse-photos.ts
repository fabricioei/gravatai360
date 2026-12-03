/**
 * Fotos oficiais de candidatura do TSE para os representantes já importados.
 * Liga cada foto ao representante pelo número sequencial do candidato (SQ_CANDIDATO), que o
 * `pnpm tse:candidatos` grava no resultado da eleição. A foto é regravada (sem metadados) em WebP.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { matchTsePhotoFiles } from "@g360/collectors";
import type { PrismaClient } from "@g360/database";
import type { PhotoStore } from "./photo-store";

export const TSE_PHOTO_SIDE = 600;

export interface TsePhotosInput {
  dir: string;
  sourceUrl: string;
  year: number;
  municipalitySlug: string;
  dryRun?: boolean;
}

export interface TsePhotosResult {
  applied: { ballotName: string; file: string; backToReview: boolean }[];
  unchanged: string[];
  missing: string[];
  failed: { ballotName: string; file: string; reason: string }[];
}

async function listFiles(dir: string, depth = 2): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth > 0) out.push(...(await listFiles(full, depth - 1)));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

export async function applyTsePhotos(
  prisma: PrismaClient,
  store: PhotoStore,
  input: TsePhotosInput,
): Promise<TsePhotosResult> {
  const elections = await prisma.representativeElection.findMany({
    where: {
      year: input.year,
      tseCandidateId: { not: null },
      representative: { municipality: { slug: input.municipalitySlug } },
    },
    include: { representative: true },
    orderBy: { representative: { ballotName: "asc" } },
  });
  const ids = [...new Set(elections.map((e) => e.tseCandidateId!))];
  const files = matchTsePhotoFiles(await listFiles(input.dir), ids);
  const result: TsePhotosResult = { applied: [], unchanged: [], missing: [], failed: [] };
  const done = new Set<string>();
  for (const e of elections) {
    const rep = e.representative;
    if (done.has(rep.id)) continue;
    done.add(rep.id);
    const file = files.get(e.tseCandidateId!);
    if (!file) {
      result.missing.push(rep.ballotName);
      continue;
    }
    let body: Buffer;
    try {
      body = await sharp(await readFile(file), { limitInputPixels: 40_000_000, failOn: "error" })
        .rotate()
        .resize({
          width: TSE_PHOTO_SIDE,
          height: TSE_PHOTO_SIDE,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      result.failed.push({ ballotName: rep.ballotName, file, reason: "imagem ilegível" });
      continue;
    }
    const key = `representantes/${createHash("sha256").update(body).digest("hex").slice(0, 32)}.webp`;
    const photoUrl = `/api/fotos/${key}`;
    if (rep.photoUrl === photoUrl && rep.photoSourceUrl === input.sourceUrl) {
      result.unchanged.push(rep.ballotName);
      continue;
    }
    const backToReview = rep.status === "PUBLISHED";
    if (!input.dryRun) {
      await store.put(key, body);
      await prisma.representative.update({
        where: { id: rep.id },
        data: {
          photoUrl,
          photoSourceUrl: input.sourceUrl,
          // Mesmo critério da importação: perfil publicado que muda volta para revisão humana.
          ...(backToReview ? { status: "AWAITING_REVIEW" as const } : {}),
        },
      });
    }
    result.applied.push({ ballotName: rep.ballotName, file, backToReview });
  }
  return result;
}
