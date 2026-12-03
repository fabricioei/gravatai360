/**
 * Resumos em linguagem simples: o texto oficial que serve de base, os candidatos sem resumo e o resumo
 * publicado. Nada aqui chama IA: o rascunho é escrito pelo pacote @g360/ai e revisado por uma pessoa.
 *
 * O resumo só aparece no site se estiver PUBLISHED e se o texto oficial ainda for o mesmo usado na revisão
 * (sourceHash). Mudou a origem (ex.: novo aditivo, nova etapa), o resumo some até alguém revisar de novo.
 */
import { createHash } from "node:crypto";
import { BILL_STAGE, MODALITY_LABEL, billCanHaveImpact, formatBRL, formatDay } from "@g360/shared";
import type { PrismaClient } from "./generated/prisma/client";

export const SUMMARY_KINDS = {
  bill: "Projeto de lei",
  /** "O que muda para você": efeito prático na vida do morador (só tipos que podem mudar regras). */
  billImpact: "O que muda para você",
  procurement: "Licitação",
  contract: "Contrato",
} as const;
export type SummaryKind = keyof typeof SUMMARY_KINDS;

export function isSummaryKind(v: unknown): v is SummaryKind {
  return typeof v === "string" && v in SUMMARY_KINDS;
}

export interface SummarySource {
  kind: SummaryKind;
  id: string;
  municipalityId: string;
  title: string;
  /** Página do registro no site. */
  url: string;
  /** Texto oficial, montado só com campos coletados da fonte. */
  text: string;
  hash: string;
}

const VISIBLE = ["VALIDATED", "PUBLISHED", "CORRECTED"] as (
  | "VALIDATED"
  | "PUBLISHED"
  | "CORRECTED"
)[];

const day = (d: Date | null | undefined) =>
  d ? formatDay(d, { day: "2-digit", month: "2-digit", year: "numeric" }) : null;
const money = (v: { toString(): string } | null | undefined) => (v == null ? null : formatBRL(v));
const lines = (pairs: [string, string | null | undefined][]) =>
  pairs
    .filter(([, v]) => v != null && String(v).trim() !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");

export function hashSource(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

/** Texto oficial de um registro visível; null se não existe ou não está público. */
export async function summarySource(
  prisma: PrismaClient,
  kind: SummaryKind,
  id: string,
  opts: { hideDemo?: boolean } = {},
): Promise<SummarySource | null> {
  const notDemo = opts.hideDemo ? { origin: { not: "DEMO" as const } } : {};
  if (kind === "bill" || kind === "billImpact") {
    const b = await prisma.legislativeProject.findFirst({
      where: { id, status: "PUBLISHED", ...notDemo },
      include: { authors: { select: { authorName: true } } },
    });
    if (!b) return null;
    if (kind === "billImpact" && !billCanHaveImpact(b.kind)) return null;
    const text = lines([
      ["Tipo e número", `${b.kind} ${b.number}/${b.year}`],
      ["Ementa", b.summary],
      ["Autoria", b.authors.map((a) => a.authorName).join(", ")],
      ["Protocolado em", day(b.filedAt)],
      ["Situação", BILL_STAGE[b.stage]],
      ["Temas", b.topics.join(", ")],
    ]);
    return {
      kind,
      id,
      municipalityId: b.municipalityId,
      title: `${b.kind} ${b.number}/${b.year}`,
      url: `/projetos-de-lei/${b.id}`,
      text,
      hash: hashSource(text),
    };
  }
  if (kind === "procurement") {
    const p = await prisma.procurement.findFirst({
      where: { id, editorial: { in: VISIBLE }, ...notDemo },
    });
    if (!p) return null;
    const text = lines([
      ["Processo", p.processNumber],
      ["Modalidade", MODALITY_LABEL[p.modality] ?? p.modality],
      ["Objeto", p.object],
      ["Órgão", p.agency],
      ["Valor estimado", money(p.estimatedValue)],
      ["Valor homologado", money(p.awardedValue)],
      ["Situação", p.status],
      ["Abertura", day(p.openingAt)],
      ["Publicada em", day(p.publishedAt)],
    ]);
    return {
      kind,
      id,
      municipalityId: p.municipalityId,
      title: p.processNumber ? `Licitação ${p.processNumber}` : "Licitação",
      url: `/licitacoes/${p.id}`,
      text,
      hash: hashSource(text),
    };
  }
  const c = await prisma.contract.findFirst({
    where: { id, editorial: { in: VISIBLE }, ...notDemo },
    include: {
      supplier: { select: { name: true } },
      amendments: { orderBy: { number: "asc" } },
    },
  });
  if (!c) return null;
  const amendments = c.amendments.map((a) =>
    [
      `aditivo ${a.number} (${a.kind})`,
      a.valueDelta != null ? `valor ${money(a.valueDelta)}` : null,
      a.newEndsAt ? `novo fim ${day(a.newEndsAt)}` : null,
      a.signedAt ? `assinado em ${day(a.signedAt)}` : null,
    ]
      .filter(Boolean)
      .join(", "),
  );
  const text = lines([
    ["Contrato", c.number],
    ["Objeto", c.object],
    ["Órgão", c.agency],
    ["Fornecedor", c.supplier?.name],
    ["Valor", money(c.value)],
    ["Assinado em", day(c.signedAt)],
    [
      "Vigência",
      c.startsAt || c.endsAt ? `${day(c.startsAt) ?? "?"} a ${day(c.endsAt) ?? "?"}` : null,
    ],
    ["Aditivos", amendments.join("; ")],
  ]);
  return {
    kind,
    id,
    municipalityId: c.municipalityId,
    title: `Contrato ${c.number}`,
    url: `/contratos/${c.id}`,
    text,
    hash: hashSource(text),
  };
}

/** Registros visíveis do município ainda sem resumo (nem rascunho), mais recentes primeiro. */
export async function summaryCandidates(
  prisma: PrismaClient,
  municipalityId: string,
  kind: SummaryKind,
  opts: { limit?: number; hideDemo?: boolean } = {},
): Promise<string[]> {
  const take = Math.min(Math.max(opts.limit ?? 5, 1), 50);
  const done = await prisma.plainSummary.findMany({ where: { kind }, select: { entityId: true } });
  const skip = done.map((d) => d.entityId);
  const notDemo = opts.hideDemo ? { origin: { not: "DEMO" as const } } : {};
  if (kind === "bill") {
    const rows = await prisma.legislativeProject.findMany({
      where: { municipalityId, status: "PUBLISHED", id: { notIn: skip }, ...notDemo },
      orderBy: [{ year: "desc" }, { number: "desc" }],
      take,
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
  if (kind === "billImpact") {
    // O tipo vem escrito como na fonte ("Requerimento", "Projeto de Lei do Executivo"…): filtra aqui.
    const rows = await prisma.legislativeProject.findMany({
      where: { municipalityId, status: "PUBLISHED", id: { notIn: skip }, ...notDemo },
      orderBy: [{ year: "desc" }, { number: "desc" }],
      select: { id: true, kind: true },
    });
    return rows
      .filter((r) => billCanHaveImpact(r.kind))
      .slice(0, take)
      .map((r) => r.id);
  }
  if (kind === "procurement") {
    const rows = await prisma.procurement.findMany({
      where: { municipalityId, editorial: { in: VISIBLE }, id: { notIn: skip }, ...notDemo },
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { collectedAt: "desc" }],
      take,
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
  const rows = await prisma.contract.findMany({
    where: { municipalityId, editorial: { in: VISIBLE }, id: { notIn: skip }, ...notDemo },
    orderBy: [{ signedAt: { sort: "desc", nulls: "last" } }, { collectedAt: "desc" }],
    take,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export interface PublishedSummary {
  text: string;
  reviewedAt: Date | null;
}

/** Resumo para mostrar no site: publicado e ainda baseado no texto oficial atual. */
export async function publishedSummary(
  prisma: PrismaClient,
  kind: SummaryKind,
  id: string,
  opts: { hideDemo?: boolean } = {},
): Promise<PublishedSummary | null> {
  const s = await prisma.plainSummary.findUnique({
    where: { kind_entityId: { kind, entityId: id } },
  });
  if (!s || s.status !== "PUBLISHED") return null;
  const src = await summarySource(prisma, kind, id, opts);
  if (!src || src.hash !== s.sourceHash) return null;
  return { text: s.text, reviewedAt: s.reviewedAt };
}
