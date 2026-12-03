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

export const RREO_ANEXO_RECEITAS = "RREO-Anexo 01";
export const RREO_ANEXO_FUNCOES = "RREO-Anexo 02";

/** Bimestres disponíveis de um anexo, do mais recente para o mais antigo. */
export async function listRreoPeriods(anexo = RREO_ANEXO_RECEITAS) {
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
    .filter((k): k is NonNullable<typeof k> => k !== null && k.anexo === anexo)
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

/** Escolhe o bimestre pedido (?periodo=AAAA-B) ou o mais recente do anexo. */
export async function pickRreo(anexo: string, wanted?: string) {
  const periods = await listRreoPeriods(anexo).catch(() => []);
  const m = /^(\d{4})-(\d)$/.exec(wanted ?? "");
  const current =
    (m && periods.find((p) => p.exercicio === +m[1]! && p.periodo === +m[2]!)) || periods[0];
  const doc = current ? await getRreo(current.exercicio, current.periodo, anexo) : null;
  return { periods, doc };
}

/* RGF (Relatório de Gestão Fiscal): documentos "rgf:<exercício>:<período>:<anexo>". */
export const RGF_ANEXO_PESSOAL = "RGF-Anexo 01";
export const RGF_ANEXO_DIVIDA = "RGF-Anexo 02";

export interface RgfDoc extends RreoDoc {
  /** "Q" = quadrimestre, "S" = semestre. */
  periodicidade: "Q" | "S";
}

export async function listRgfPeriods(anexo: string) {
  const m = await getMunicipality();
  if (!m) return [];
  const docs = await prisma.sourceDocument.findMany({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: { startsWith: "rgf:", endsWith: `:${anexo}` },
      status: { not: "ARCHIVED" },
    },
    select: { externalId: true },
  });
  return docs
    .map((d) => /^rgf:(\d{4}):(\d):(.+)$/.exec(d.externalId))
    .filter((x): x is RegExpExecArray => x !== null && x[3] === anexo)
    .map((x) => ({ exercicio: Number(x[1]), periodo: Number(x[2]) }))
    .sort((a, b) => b.exercicio - a.exercicio || b.periodo - a.periodo);
}

export async function getRgf(exercicio: number, periodo: number, anexo: string) {
  const m = await getMunicipality();
  if (!m) return null;
  const d = await prisma.sourceDocument.findFirst({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: `rgf:${exercicio}:${periodo}:${anexo}`,
      status: { not: "ARCHIVED" },
    },
  });
  if (!d) return null;
  const raw = d.rawData as { rows?: RreoRowInput[]; periodicidade?: string } | null;
  return {
    id: d.id,
    exercicio,
    periodo,
    anexo,
    url: d.url,
    collectedAt: d.collectedAt,
    version: d.currentVersion,
    periodicidade: raw?.periodicidade === "S" ? "S" : "Q",
    rows: Array.isArray(raw?.rows) ? raw.rows : [],
  } satisfies RgfDoc;
}

/** Escolhe o período pedido (?periodo=AAAA-P) ou o mais recente do anexo. */
export async function pickRgf(anexo: string, wanted?: string) {
  const periods = await listRgfPeriods(anexo).catch(() => []);
  const m = /^(\d{4})-(\d)$/.exec(wanted ?? "");
  const current =
    (m && periods.find((p) => p.exercicio === +m[1]! && p.periodo === +m[2]!)) || periods[0];
  const doc = current ? await getRgf(current.exercicio, current.periodo, anexo) : null;
  return { periods, doc };
}

/** Último período de cada exercício (para a evolução anual). */
export async function lastRgfOfEachYear(anexo: string) {
  const periods = await listRgfPeriods(anexo).catch(() => []);
  const seen = new Set<number>();
  const picks = periods.filter((p) => !seen.has(p.exercicio) && seen.add(p.exercicio));
  const docs = await Promise.all(picks.map((p) => getRgf(p.exercicio, p.periodo, anexo)));
  return docs.filter((d): d is RgfDoc => d !== null);
}
