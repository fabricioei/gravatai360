import { prisma, type Prisma } from "@g360/database";
import { contentHash } from "@g360/shared";
import type { CollectedRecord } from "@g360/collectors";

export type UpsertOutcome = "created" | "updated" | "unchanged";

/**
 * Persistência idempotente de documento coletado com versionamento:
 *  - mesma fonte + mesmo id externo + mesmo hash → nada muda (idempotência/deduplicação);
 *  - hash diferente → nova versão preservando a anterior e voltando para validação.
 */
export async function upsertSourceDocument(
  sourceId: string,
  record: CollectedRecord,
  opts: { municipalityId?: string | null; text?: string | null } = {},
  db: Pick<typeof prisma, "$transaction"> = prisma,
): Promise<UpsertOutcome> {
  try {
    return await upsertOnce(sourceId, record, opts, db);
  } catch (e) {
    // Corrida com outra execução que criou o mesmo documento entre a leitura e a
    // gravação: na segunda tentativa ele já existe e cai no caminho de atualização.
    if (isUniqueViolation(e)) return upsertOnce(sourceId, record, opts, db);
    throw e;
  }
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
}

async function upsertOnce(
  sourceId: string,
  record: CollectedRecord,
  opts: { municipalityId?: string | null; text?: string | null },
  db: Pick<typeof prisma, "$transaction">,
): Promise<UpsertOutcome> {
  const hash = contentHash(record.data);
  return db.$transaction(async (tx) => {
    const existing = await tx.sourceDocument.findUnique({
      where: { sourceId_externalId: { sourceId, externalId: record.externalId } },
      select: { id: true, contentHash: true, currentVersion: true },
    });
    const raw = record.data as Prisma.InputJsonValue;
    if (!existing) {
      await tx.sourceDocument.create({
        data: {
          sourceId,
          municipalityId: opts.municipalityId ?? null,
          externalId: record.externalId,
          title: record.title ?? record.externalId,
          url: record.url,
          publishedAt: record.publishedAt ?? null,
          contentHash: hash,
          rawData: raw,
          versions: {
            create: { version: 1, contentHash: hash, rawData: raw, text: opts.text ?? null },
          },
        },
      });
      return "created";
    }
    if (existing.contentHash === hash) {
      await tx.sourceDocument.update({
        where: { id: existing.id },
        data: { collectedAt: new Date() },
      });
      return "unchanged";
    }
    const version = existing.currentVersion + 1;
    await tx.documentVersion.create({
      data: {
        documentId: existing.id,
        version,
        contentHash: hash,
        rawData: raw,
        text: opts.text ?? null,
        diffSummary: "Conteúdo alterado na origem.",
      },
    });
    await tx.sourceDocument.update({
      where: { id: existing.id },
      data: {
        contentHash: hash,
        currentVersion: version,
        rawData: raw,
        title: record.title ?? undefined,
        url: record.url,
        status: "VALIDATING", // alteração na origem exige nova validação
        collectedAt: new Date(),
      },
    });
    return "updated";
  });
}
