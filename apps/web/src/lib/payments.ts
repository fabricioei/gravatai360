import "server-only";
import { cache } from "react";
import { prisma, type Prisma } from "@g360/database";
import { getMunicipality } from "./data";

/**
 * Leitura pública das despesas por credor vindas da API oficial de dados abertos do Atende.Net
 * (coletor atende.despesas). São números oficiais, acumulados no exercício até a data da consulta.
 * Pessoas físicas aparecem só somadas, sem nome nem CPF.
 */
export const ATENDE_SOURCE_SLUG = "prefeitura-gravatai-atende";
export const PAYMENTS_PAGE_SIZE = 25;
export const ATENDE_TRANSPARENCY_URL = "https://gravatai.atende.net/transparencia";

const atendeSource = cache(async () =>
  prisma.publicSource.findUnique({ where: { slug: ATENDE_SOURCE_SLUG }, select: { id: true } }),
);

const num = (v: Prisma.Decimal | null | undefined) => (v ? Number(v) : 0);

async function baseWhere(year?: number) {
  const [m, s] = await Promise.all([getMunicipality(), atendeSource()]);
  if (!m || !s) return null;
  return {
    municipalityId: m.id,
    sourceId: s.id,
    ...(year ? { fiscalYear: year } : {}),
  } satisfies Prisma.ExpenseWhereInput;
}

export async function listPaymentYears(): Promise<number[]> {
  const where = await baseWhere();
  if (!where) return [];
  const rows = await prisma.expense.findMany({
    where,
    distinct: ["fiscalYear"],
    select: { fiscalYear: true },
    orderBy: { fiscalYear: "desc" },
  });
  return rows.map((r) => r.fiscalYear);
}

export interface PaymentsFilter {
  year: number;
  agency?: string;
  q?: string;
  page: number;
}

export interface CreditorRow {
  supplierId: string | null;
  name: string;
  document: string | null;
  committed: number;
  paid: number;
}

export async function getPayments(f: PaymentsFilter) {
  const where = await baseWhere(f.year);
  if (!where) return null;
  const scoped: Prisma.ExpenseWhereInput = {
    ...where,
    ...(f.agency ? { agency: f.agency } : {}),
    ...(f.q ? { supplier: { name: { contains: f.q, mode: "insensitive" } } } : {}),
  };
  const [byStage, agencies, latest] = await Promise.all([
    prisma.expense.groupBy({
      by: ["stage"],
      where: scoped,
      _sum: { amount: true },
    }),
    prisma.expense.findMany({
      where: { ...where, stage: "PAID" },
      distinct: ["agency"],
      select: { agency: true },
      orderBy: { agency: "asc" },
    }),
    prisma.expense.findFirst({
      where,
      orderBy: { collectedAt: "desc" },
      select: { collectedAt: true, rawData: true, sourceUrl: true },
    }),
  ]);
  const totals = Object.fromEntries(byStage.map((r) => [r.stage, num(r._sum.amount)])) as Record<
    string,
    number
  >;

  // Ranking por valor pago. O grupo sem fornecedor é o das pessoas físicas.
  const groups = await prisma.expense.groupBy({
    by: ["supplierId"],
    where: { ...scoped, stage: "PAID" },
    _sum: { amount: true },
    orderBy: { _sum: { amount: "desc" } },
  });
  const total = groups.length;
  const pageRows = groups.slice((f.page - 1) * PAYMENTS_PAGE_SIZE, f.page * PAYMENTS_PAGE_SIZE);
  const ids = pageRows.map((g) => g.supplierId).filter((x): x is string => Boolean(x));
  const [suppliers, committed] = await Promise.all([
    prisma.supplier.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, document: true },
    }),
    prisma.expense.groupBy({
      by: ["supplierId"],
      where: {
        ...scoped,
        stage: "COMMITTED",
        OR: [
          { supplierId: { in: ids } },
          ...(pageRows.some((g) => !g.supplierId) ? [{ supplierId: null }] : []),
        ],
      },
      _sum: { amount: true },
    }),
  ]);
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  const committedBy = new Map(committed.map((c) => [c.supplierId, num(c._sum.amount)]));
  const rows: CreditorRow[] = pageRows.map((g) => {
    const s = g.supplierId ? byId.get(g.supplierId) : null;
    return {
      supplierId: g.supplierId,
      name: s?.name ?? "Pessoas físicas (somadas, sem nomes)",
      document: s?.document ?? null,
      committed: committedBy.get(g.supplierId) ?? 0,
      paid: num(g._sum.amount),
    };
  });
  const ate = (latest?.rawData as { ate?: unknown } | null)?.ate;
  return {
    totals: {
      committed: totals.COMMITTED ?? 0,
      liquidated: totals.LIQUIDATED ?? 0,
      paid: totals.PAID ?? 0,
    },
    agencies: agencies.map((a) => a.agency).filter((a): a is string => Boolean(a)),
    rows,
    total,
    pages: Math.max(1, Math.ceil(total / PAYMENTS_PAGE_SIZE)),
    upTo: typeof ate === "string" ? ate : null,
    collectedAt: latest?.collectedAt ?? null,
  };
}

/** Valores recebidos por um fornecedor, por exercício (só CNPJ). */
export const getSupplierPayments = cache(async (supplierId: string) => {
  const where = await baseWhere();
  if (!where) return [];
  const rows = await prisma.expense.groupBy({
    by: ["fiscalYear", "stage"],
    where: { ...where, supplierId },
    _sum: { amount: true },
    orderBy: { fiscalYear: "desc" },
  });
  const years = new Map<
    number,
    { year: number; committed: number; liquidated: number; paid: number }
  >();
  for (const r of rows) {
    const y = years.get(r.fiscalYear) ?? {
      year: r.fiscalYear,
      committed: 0,
      liquidated: 0,
      paid: 0,
    };
    const v = num(r._sum.amount);
    if (r.stage === "COMMITTED") y.committed = v;
    if (r.stage === "LIQUIDATED") y.liquidated = v;
    if (r.stage === "PAID") y.paid = v;
    years.set(r.fiscalYear, y);
  }
  return [...years.values()];
});

/** Formato gravado pelo coletor atende.pessoal (packages/collectors/src/atende.ts). */
export interface AtendeStaffSnapshot {
  dataReferencia: string;
  totalRegistros: number;
  lidos: number;
  amostra: boolean;
  regimes: Record<string, number>;
  classificacoes: Record<string, number>;
  lotacoes: { lotacao: string; total: number }[];
  cargos: {
    cargo: string;
    total: number;
    afastados: number;
    salarioBase: { n: number; min: number; mediana: number; max: number } | null;
  }[];
}

/** Último quadro de pessoal gravado pelo coletor atende.pessoal (só totais, sem nomes). */
export const getStaffSnapshot = cache(async () => {
  const s = await atendeSource();
  if (!s) return null;
  const doc = await prisma.sourceDocument.findUnique({
    where: { sourceId_externalId: { sourceId: s.id, externalId: "pessoal:quadro" } },
    select: { rawData: true, url: true, collectedAt: true },
  });
  const d = doc?.rawData as Partial<AtendeStaffSnapshot> | null | undefined;
  if (!doc || !d || !Array.isArray(d.cargos) || d.amostra) return null;
  return { ...(d as AtendeStaffSnapshot), url: doc.url, collectedAt: doc.collectedAt };
});
