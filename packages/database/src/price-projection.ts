/**
 * Itens das licitações (LicitaCon) e referência de preço (mediana do mesmo item em outros órgãos do RS).
 * A comparação de cada item é guardada no próprio item (priceStatus, pricePct) e recalculada sempre que o
 * item ou a referência mudam. A revisão humana (priceReview = DISMISSED) nunca é apagada pela coleta.
 */
import type { LicitaconItem, PriceReferenceData } from "@g360/collectors";
import {
  comparePrice,
  contentHash,
  hasBdi,
  isAwardedResult,
  priceKey,
  priceStats,
  type PriceStats,
} from "@g360/shared";
import type { Prisma, PrismaClient } from "./generated/prisma/client";
import type { ProjectionInput, ProjectionResult } from "./pncp-projection";

type Db = Pick<PrismaClient, "procurementItem" | "priceReference">;

/** Valores do leiaute: "1234.56" (consolidado) ou "1.234,56". */
function money(v: string | undefined): number | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}

const intOr = (v: string, d: number) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : d;
};

const statsOf = (r: {
  sampleCount: number;
  agencyCount: number;
  median: Prisma.Decimal | number;
  q1: Prisma.Decimal | number;
  q3: Prisma.Decimal | number;
  min: Prisma.Decimal | number;
  max: Prisma.Decimal | number;
}): PriceStats => ({
  samples: r.sampleCount,
  agencies: r.agencyCount,
  median: Number(r.median),
  q1: Number(r.q1),
  q3: Number(r.q3),
  min: Number(r.min),
  max: Number(r.max),
});

/** Item comparável: adjudicado, sem BDI (obra), com preço homologado e chave. */
export function itemPriceKey(i: LicitaconItem) {
  if (!isAwardedResult(i.resultado) || hasBdi(i.bdiEstimado, i.bdiHomologado)) return null;
  if (!((money(i.homologado) ?? 0) > 0)) return null;
  return priceKey(i.descricao, i.unidade);
}

/**
 * Grava os itens de uma licitação: cria os novos, atualiza os que mudaram e apaga os que saíram da fonte.
 * A revisão humana de preço dos itens que continuam é mantida.
 */
export async function syncProcurementItems(
  db: Db,
  procurementId: string,
  year: number | null,
  itens: LicitaconItem[],
) {
  const existing = await db.procurementItem.findMany({
    where: { procurementId },
    select: { id: true, lot: true, number: true },
  });
  const byKey = new Map(existing.map((e) => [`${e.lot}|${e.number}`, e.id]));
  const seen = new Set<string>();
  const keys = [...new Set(itens.map(itemPriceKey).filter((k): k is string => Boolean(k)))];
  const refs = year
    ? await db.priceReference.findMany({ where: { year, priceKey: { in: keys } } })
    : [];
  const refByKey = new Map(refs.map((r) => [r.priceKey, r]));

  for (const i of itens) {
    const lot = intOr(i.lote, 0);
    const number = intOr(i.item, -1);
    if (number < 0) continue;
    const k = `${lot}|${number}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const key = itemPriceKey(i);
    const awarded = money(i.homologado);
    const ref = key ? refByKey.get(key) : undefined;
    const cmp = key ? comparePrice(awarded, ref ? statsOf(ref) : null) : null;
    const data = {
      description: i.descricao || "(item sem descrição na fonte)",
      quantity: money(i.quantidade),
      unit: i.unidade || null,
      estimatedUnit: money(i.estimado),
      awardedUnit: awarded,
      result: i.resultado || null,
      year,
      priceKey: key,
      priceStatus: cmp?.status ?? null,
      pricePct: cmp?.pct ?? null,
      priceReferenceId: ref?.id ?? null,
    };
    const id = byKey.get(k);
    if (id) await db.procurementItem.update({ where: { id }, data });
    else await db.procurementItem.create({ data: { procurementId, lot, number, ...data } });
  }
  const gone = existing.filter((e) => !seen.has(`${e.lot}|${e.number}`)).map((e) => e.id);
  if (gone.length) await db.procurementItem.deleteMany({ where: { id: { in: gone } } });
  return { items: seen.size, removed: gone.length };
}

/** Referência de preço (coletor tcers.licitacon.precos) e recálculo dos itens de Gravataí com a mesma chave. */
export async function projectPriceReference(
  db: Db,
  input: ProjectionInput,
): Promise<ProjectionResult> {
  const d = input.data as PriceReferenceData;
  if (!d?.priceKey || !Number.isInteger(d.year) || !Array.isArray(d.samples)) {
    return { outcome: "skipped", issue: `Referência de preço inválida (${input.externalId}).` };
  }
  const stats = priceStats(d.samples);
  if (!stats) return { outcome: "skipped", issue: `Referência sem preços (${input.externalId}).` };
  const fields = {
    description: d.description,
    unit: d.unit,
    sampleCount: stats.samples,
    agencyCount: stats.agencies,
    median: stats.median,
    q1: stats.q1,
    q3: stats.q3,
    min: stats.min,
    max: stats.max,
    samples: d.samples as unknown as Prisma.InputJsonValue,
    sourceYears: d.sourceYears,
    sourceUrl: input.url,
    method: d.method,
    computedAt: new Date(),
  };
  const before = await db.priceReference.findUnique({
    where: { priceKey_year: { priceKey: d.priceKey, year: d.year } },
    select: { id: true, samples: true, method: true },
  });
  const unchanged =
    before &&
    before.method === d.method &&
    contentHash(before.samples) === contentHash(d.samples as unknown as Prisma.JsonValue);
  const ref = before
    ? await db.priceReference.update({ where: { id: before.id }, data: fields })
    : await db.priceReference.create({
        data: { priceKey: d.priceKey, year: d.year, ...fields },
      });

  const items = await db.procurementItem.findMany({
    where: { priceKey: d.priceKey, year: d.year },
    select: { id: true, awardedUnit: true },
  });
  for (const it of items) {
    const cmp = comparePrice(it.awardedUnit === null ? null : Number(it.awardedUnit), stats);
    await db.procurementItem.update({
      where: { id: it.id },
      data: { priceStatus: cmp.status, pricePct: cmp.pct, priceReferenceId: ref.id },
    });
  }
  return { outcome: !before ? "created" : unchanged ? "unchanged" : "updated" };
}
