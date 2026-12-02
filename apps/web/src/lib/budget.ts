import "server-only";
import { prisma } from "@g360/database";
import type { RreoRowInput } from "@g360/shared";
import { getMunicipality } from "./data";

/**
 * RREO do SICONFI guardado pelo coletor (documentos "rreo:<exercício>:<bimestre>:<anexo>").
 * Mostra as linhas exatamente como publicadas; não há transformação.
 */
export interface RreoDoc {
  id: string;
  exercicio: number;
  periodo: number;
  anexo: string;
  url: string;
  collectedAt: Date;
  version: number;
  rows: RreoRowInput[];
}

function parseKey(externalId: string) {
  const m = /^rreo:(\d{4}):(\d):(.+)$/.exec(externalId);
  return m ? { exercicio: Number(m[1]), periodo: Number(m[2]), anexo: m[3]! } : null;
}

export async function listRreoPeriods() {
  const m = await getMunicipality();
  if (!m) return [];
  const docs = await prisma.sourceDocument.findMany({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: { startsWith: "rreo:" },
      status: { not: "ARCHIVED" },
    },
    select: { externalId: true },
  });
  return docs
    .map((d) => parseKey(d.externalId))
    .filter((k): k is NonNullable<typeof k> => k !== null)
    .sort((a, b) => b.exercicio - a.exercicio || b.periodo - a.periodo);
}

export async function getRreo(exercicio: number, periodo: number, anexo = "RREO-Anexo 01") {
  const m = await getMunicipality();
  if (!m) return null;
  const d = await prisma.sourceDocument.findFirst({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: `rreo:${exercicio}:${periodo}:${anexo}`,
      status: { not: "ARCHIVED" },
    },
  });
  if (!d) return null;
  const raw = d.rawData as { rows?: RreoRowInput[] } | null;
  return {
    id: d.id,
    exercicio,
    periodo,
    anexo,
    url: d.url,
    collectedAt: d.collectedAt,
    version: d.currentVersion,
    rows: Array.isArray(raw?.rows) ? raw.rows : [],
  } satisfies RreoDoc;
}
