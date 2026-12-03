/**
 * Projeção das normas coletadas do Portal de Legislação oficial (CESPRO) nas tabelas laws e decrees.
 *
 * - Norma nova entra publicada (origem AUTOMATED): é a listagem oficial do Município, com link para o
 *   texto integral, e o painel pode tirá-la do ar (status ARCHIVED), o que a coleta nunca desfaz.
 * - A coleta só altera o que a fonte informa (ementa, data do ato, situação e link). Projeto de origem,
 *   datas de publicação e vigência e o status editorial ficam como estão.
 * - Lei ou decreto já importado à mão é completado com a situação oficial, sem trocar o link escolhido
 *   pelo editor.
 */
import type { CesproNorm } from "@g360/collectors";
import { contentHash } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";
import type { ProjectionInput, ProjectionResult } from "./pncp-projection";

type Db = Pick<PrismaClient, "law" | "decree">;

const toDay = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

function isNorm(d: unknown): d is CesproNorm {
  const n = d as Partial<CesproNorm> | null;
  return Boolean(
    n &&
      (n.group === "law" || n.group === "decree") &&
      typeof n.kind === "string" &&
      typeof n.numberText === "string" &&
      Number.isInteger(n.number) &&
      Number.isInteger(n.year) &&
      typeof n.summary === "string" &&
      typeof n.url === "string" &&
      n.url.startsWith("https://"),
  );
}

/** Variações do número do decreto ("24.796" ↔ "24796") para achar o mesmo ato importado à mão. */
export function decreeNumberVariants(numberText: string) {
  const plain = numberText.replace(/\./g, "").replace(/^0+(?=\d)/, "");
  const dotted = plain.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return [...new Set([numberText, plain, dotted])];
}

export async function projectLegislationDocument(
  db: Db,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  if (!isNorm(input.data)) {
    return { outcome: "skipped", issue: `Norma em formato inesperado: ${input.externalId}` };
  }
  const n = input.data;
  const hash = contentHash(n);
  const source = {
    summary: n.summary,
    sourceStatus: n.status,
    sourceStatusNote: n.statusNote,
    externalId: input.externalId,
  };

  if (n.group === "law") {
    const key = {
      municipalityId: input.municipalityId,
      kind: n.kind,
      number: n.number,
      year: n.year,
    };
    const existing = await db.law.findUnique({
      where: { municipalityId_kind_number_year: key },
      select: { id: true, contentHash: true, origin: true, sanctionedAt: true },
    });
    if (!existing) {
      await db.law.create({
        data: {
          ...key,
          ...source,
          sanctionedAt: toDay(n.date),
          officialUrl: n.url,
          contentHash: hash,
          status: "PUBLISHED",
          origin: "AUTOMATED",
        },
      });
      return { outcome: "created" };
    }
    if (existing.contentHash === hash) return { outcome: "unchanged" };
    const automated = existing.origin === "AUTOMATED";
    await db.law.update({
      where: { id: existing.id },
      data: {
        ...source,
        ...(automated || !existing.sanctionedAt ? { sanctionedAt: toDay(n.date) } : {}),
        ...(automated ? { officialUrl: n.url } : {}),
        contentHash: hash,
      },
    });
    return { outcome: "updated" };
  }

  const existing = await db.decree.findFirst({
    where: {
      municipalityId: input.municipalityId,
      year: n.year,
      number: { in: decreeNumberVariants(n.numberText) },
    },
    select: { id: true, contentHash: true, origin: true },
  });
  if (!existing) {
    await db.decree.create({
      data: {
        municipalityId: input.municipalityId,
        number: n.numberText,
        year: n.year,
        ...source,
        signedAt: toDay(n.date),
        officialUrl: n.url,
        contentHash: hash,
        status: "PUBLISHED",
        origin: "AUTOMATED",
      },
    });
    return { outcome: "created" };
  }
  if (existing.contentHash === hash) return { outcome: "unchanged" };
  const automated = existing.origin === "AUTOMATED";
  await db.decree.update({
    where: { id: existing.id },
    data: {
      ...source,
      signedAt: toDay(n.date),
      ...(automated ? { officialUrl: n.url } : {}),
      contentHash: hash,
    },
  });
  return { outcome: "updated" };
}
