import "server-only";
import { cache } from "react";
import { prisma, type Prisma } from "@g360/database";
import {
  agencyGroupWhere,
  camaraAgencyNames,
  type AgencyGroup,
} from "@g360/database/procurement-filter";
import { getMunicipality } from "./data";
import { summarizePriceExcess } from "@g360/shared";

/**
 * Leitura pública de licitações, contratos e fornecedores.
 * Dados de fonte oficial estruturada (PNCP) aparecem após as verificações automáticas
 * (editorial VALIDATED) ou revisão humana (PUBLISHED/CORRECTED). DEMO nunca aparece em produção.
 */
const notDemo: { origin?: { not: "DEMO" } } =
  process.env.NODE_ENV === "production" ? { origin: { not: "DEMO" } } : {};
type VisibleStatus = "VALIDATED" | "PUBLISHED" | "CORRECTED";
const visible = {
  editorial: { in: ["VALIDATED", "PUBLISHED", "CORRECTED"] as VisibleStatus[] },
  ...notDemo,
};
/** Nas listas e contagens, a publicação repetida no PNCP fica de fora (ver linkPncpTwins). */
const listed = { ...visible, duplicateOfId: null };

export const PAGE_SIZE = 20;

const num = (v: Prisma.Decimal | null | undefined) =>
  v === null || v === undefined ? null : Number(v);

function yearRange(year?: number) {
  if (!year) return undefined;
  return {
    gte: new Date(`${year}-01-01T00:00:00-03:00`),
    lt: new Date(`${year + 1}-01-01T00:00:00-03:00`),
  };
}

export type { AgencyGroup };

/** Data "AAAA-MM-DD" válida (filtro "desde" das listas e início de mandato). */
export function parseDay(value: string | undefined): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? undefined : value;
}

const camaraNames = cache((municipalityId: string) => camaraAgencyNames(prisma, municipalityId));

/** Licitação a partir de um dia (fuso de Brasília): publicação ou, sem ela, abertura. */
function procurementSince(day: string): Prisma.ProcurementWhereInput {
  const since = new Date(`${day}T00:00:00-03:00`);
  return {
    OR: [{ publishedAt: { gte: since } }, { publishedAt: null, openingAt: { gte: since } }],
  };
}

/** Contrato a partir de um dia: assinatura ou, sem ela, início da vigência. */
function contractSince(day: string): Prisma.ContractWhereInput {
  const since = new Date(`${day}T00:00:00Z`);
  return { OR: [{ signedAt: { gte: since } }, { signedAt: null, startsAt: { gte: since } }] };
}

export async function listProcurements(f: {
  q?: string;
  modality?: string;
  year?: number;
  agency?: AgencyGroup;
  since?: string;
  page: number;
}) {
  const m = await getMunicipality();
  if (!m)
    return { rows: [], total: 0, pages: 1, years: [] as number[], modalities: [] as string[] };
  const and: Prisma.ProcurementWhereInput[] = [];
  if (f.agency) and.push(agencyGroupWhere(f.agency, await camaraNames(m.id)));
  if (f.since) and.push(procurementSince(f.since));
  // LicitaCon não traz data de publicação: sem ela, vale o ano da abertura das propostas.
  if (f.year)
    and.push({
      OR: [{ publishedAt: yearRange(f.year) }, { publishedAt: null, openingAt: yearRange(f.year) }],
    });
  const where: Prisma.ProcurementWhereInput = {
    municipalityId: m.id,
    ...listed,
    AND: and,
    ...(f.modality ? { modality: f.modality as Prisma.ProcurementWhereInput["modality"] } : {}),
    ...(f.q
      ? {
          OR: [
            { object: { contains: f.q, mode: "insensitive" } },
            { processNumber: { contains: f.q, mode: "insensitive" } },
            { agency: { contains: f.q, mode: "insensitive" } },
            { externalId: { contains: f.q } },
          ],
        }
      : {}),
  };
  const [rows, total, yearsRaw, modalitiesRaw, sum] = await Promise.all([
    prisma.procurement.findMany({
      where,
      orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        externalId: true,
        processNumber: true,
        modality: true,
        object: true,
        agency: true,
        estimatedValue: true,
        awardedValue: true,
        status: true,
        publishedAt: true,
        _count: { select: { contracts: true } },
      },
    }),
    prisma.procurement.count({ where }),
    prisma.$queryRaw<{ y: number }[]>`
      SELECT DISTINCT EXTRACT(YEAR FROM COALESCE("publishedAt", "openingAt") AT TIME ZONE 'America/Sao_Paulo')::int AS y
      FROM procurements WHERE "municipalityId" = ${m.id} AND "duplicateOfId" IS NULL
        AND COALESCE("publishedAt", "openingAt") IS NOT NULL ORDER BY 1 DESC`,
    prisma.procurement.groupBy({
      by: ["modality"],
      where: { municipalityId: m.id, ...listed },
      _count: { _all: true },
    }),
    prisma.procurement.aggregate({ where, _sum: { estimatedValue: true, awardedValue: true } }),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      estimatedValue: num(r.estimatedValue),
      awardedValue: num(r.awardedValue),
    })),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    years: yearsRaw.map((y) => y.y),
    modalities: modalitiesRaw.map((x) => x.modality),
    totals: { estimated: num(sum._sum.estimatedValue), awarded: num(sum._sum.awardedValue) },
  };
}

const twinSelect = {
  id: true,
  processNumber: true,
  agency: true,
  externalId: true,
  sourceUrl: true,
  rawData: true,
} as const;

export const getProcurement = cache(async (id: string) => {
  const m = await getMunicipality();
  if (!m) return null;
  const p = await prisma.procurement.findFirst({
    where: { id, municipalityId: m.id, ...visible },
    include: {
      contracts: {
        where: visible,
        include: { supplier: { select: { id: true, name: true, document: true } } },
        orderBy: { signedAt: { sort: "desc", nulls: "last" } },
      },
      duplicateOf: { where: visible, select: twinSelect },
      duplicates: { where: visible, select: twinSelect },
    },
  });
  if (!p) return null;
  return {
    ...p,
    estimatedValue: num(p.estimatedValue),
    awardedValue: num(p.awardedValue),
    contracts: p.contracts.map((c) => ({ ...c, value: Number(c.value) })),
  };
});

export async function listContracts(f: {
  q?: string;
  year?: number;
  active?: boolean;
  supplierId?: string;
  agency?: AgencyGroup;
  since?: string;
  page: number;
}) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1, years: [] as number[], totalValue: null };
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const and: Prisma.ContractWhereInput[] = [];
  if (f.agency) and.push(agencyGroupWhere(f.agency, await camaraNames(m.id)));
  if (f.since) and.push(contractSince(f.since));
  if (f.active) and.push({ OR: [{ endsAt: null }, { endsAt: { gte: today } }] });
  if (f.q)
    and.push({
      OR: [
        { object: { contains: f.q, mode: "insensitive" } },
        { number: { contains: f.q, mode: "insensitive" } },
        { agency: { contains: f.q, mode: "insensitive" } },
        { supplier: { name: { contains: f.q, mode: "insensitive" } } },
      ],
    });
  const where: Prisma.ContractWhereInput = {
    municipalityId: m.id,
    ...visible,
    AND: and,
    ...(f.supplierId ? { supplierId: f.supplierId } : {}),
    ...(f.year
      ? { signedAt: { gte: new Date(`${f.year}-01-01`), lt: new Date(`${f.year + 1}-01-01`) } }
      : {}),
  };
  const [rows, total, yearsRaw, sum] = await Promise.all([
    prisma.contract.findMany({
      where,
      orderBy: [{ signedAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { supplier: { select: { id: true, name: true } } },
    }),
    prisma.contract.count({ where }),
    prisma.$queryRaw<{ y: number }[]>`
      SELECT DISTINCT EXTRACT(YEAR FROM "signedAt")::int AS y
      FROM contracts WHERE "municipalityId" = ${m.id} AND "signedAt" IS NOT NULL ORDER BY 1 DESC`,
    prisma.contract.aggregate({ where, _sum: { value: true } }),
  ]);
  return {
    rows: rows.map((r) => ({ ...r, value: Number(r.value) })),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    years: yearsRaw.map((y) => y.y),
    totalValue: num(sum._sum.value),
  };
}

export const getContract = cache(async (id: string) => {
  const m = await getMunicipality();
  if (!m) return null;
  const c = await prisma.contract.findFirst({
    where: { id, municipalityId: m.id, ...visible },
    include: {
      supplier: true,
      procurement: { select: { id: true, modality: true, object: true, processNumber: true } },
      amendments: { orderBy: { number: "asc" } },
    },
  });
  if (!c) return null;
  const raw = (c.rawData ?? {}) as Record<string, unknown>;
  const n = (k: string) => (typeof raw[k] === "number" ? (raw[k] as number) : null);
  return {
    ...c,
    value: Number(c.value),
    initialValue: n("valorInicial"),
    globalValue: n("valorGlobal"),
    accumulatedValue: n("valorAcumulado"),
    kind:
      (raw.tipoContrato as { Nome?: string; nome?: string } | undefined)?.Nome ??
      (raw.tipoContrato as { nome?: string } | undefined)?.nome ??
      null,
    isRevenue: raw.receita === true,
  };
});

export const getSupplier = cache(async (id: string) => {
  const m = await getMunicipality();
  if (!m) return null;
  const s = await prisma.supplier.findUnique({ where: { id } });
  if (!s) return null;
  const agg = await prisma.contract.aggregate({
    where: { supplierId: id, municipalityId: m.id, ...visible },
    _sum: { value: true },
    _count: { _all: true },
  });
  if (agg._count._all === 0) {
    // Sem contrato visível: só aparece se recebeu pagamentos da Prefeitura (dados abertos do Atende.Net).
    const paid = await prisma.expense.count({ where: { supplierId: id, municipalityId: m.id } });
    if (paid === 0) return null;
  }
  return { ...s, contracts: agg._count._all, totalValue: num(agg._sum.value) ?? 0 };
});

export async function listProcurementsForSitemap() {
  const m = await getMunicipality();
  if (!m) return { procurements: [], contracts: [] };
  const [procurements, contracts] = await Promise.all([
    prisma.procurement.findMany({
      where: { municipalityId: m.id, ...listed },
      select: { id: true, updatedAt: true },
      take: 5000,
      orderBy: { publishedAt: { sort: "desc", nulls: "last" } },
    }),
    prisma.contract.findMany({
      where: { municipalityId: m.id, ...visible },
      select: { id: true, collectedAt: true },
      take: 5000,
      orderBy: { signedAt: { sort: "desc", nulls: "last" } },
    }),
  ]);
  return { procurements, contracts };
}

/** CNPJ formatado; chave de pessoa física (mascarada) é exibida como está. */
export function formatDocument(doc: string) {
  if (/^\d{14}$/.test(doc)) {
    return doc.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  return doc.includes("*") ? doc.split(" ")[0]! : doc;
}

/**
 * Contratos de obras e serviços de engenharia, pela categoria do processo informada no PNCP
 * (campo categoriaProcesso.Nome). Não há fonte de localização das obras ainda.
 */
export async function listWorksContracts(page: number) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1 };
  const ids = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM contracts
    WHERE "municipalityId" = ${m.id}
      AND editorial IN ('VALIDATED', 'PUBLISHED', 'CORRECTED')
      AND (${process.env.NODE_ENV !== "production"} OR origin <> 'DEMO')
      AND (
        COALESCE("rawData"->'categoriaProcesso'->>'Nome', "rawData"->'categoriaProcesso'->>'nome', '') ILIKE '%obra%'
        OR COALESCE("rawData"->'categoriaProcesso'->>'Nome', "rawData"->'categoriaProcesso'->>'nome', '') ILIKE '%engenharia%'
      )`;
  const where = { id: { in: ids.map((i) => i.id) } };
  const [rows, total] = await Promise.all([
    prisma.contract.findMany({
      where,
      orderBy: [{ signedAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { supplier: { select: { id: true, name: true } } },
    }),
    Promise.resolve(ids.length),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      value: Number(r.value),
      category:
        ((r.rawData as { categoriaProcesso?: { Nome?: string; nome?: string } } | null)
          ?.categoriaProcesso?.Nome ??
          (r.rawData as { categoriaProcesso?: { nome?: string } } | null)?.categoriaProcesso
            ?.nome) ||
        null,
    })),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/**
 * Contratações de um grupo de órgãos (Prefeitura ou Câmara) desde um dia, para as páginas do
 * prefeito e dos vereadores. O vínculo é só órgão + período do mandato: nenhum contrato é
 * atribuído a uma pessoa.
 */
export async function contractingSince(agency: AgencyGroup, since: string) {
  const m = await getMunicipality();
  if (!m) return null;
  const group = agencyGroupWhere(agency, await camaraNames(m.id));
  const [contracts, procurements] = await Promise.all([
    prisma.contract.aggregate({
      where: { municipalityId: m.id, ...visible, AND: [group, contractSince(since)] },
      _count: { _all: true },
      _sum: { value: true },
    }),
    prisma.procurement.count({
      where: { municipalityId: m.id, ...listed, AND: [group, procurementSince(since)] },
    }),
  ]);
  return {
    agency,
    since,
    contracts: contracts._count._all,
    contractsValue: num(contracts._sum.value),
    procurements,
  };
}

// ---------------------------------------------------------------------------------------------
// Preço dos itens comparado à referência (mediana do mesmo item em outros órgãos do RS, LicitaCon).
// Só aparece o que passou nos critérios (priceStatus ABOVE) e não foi ocultado na revisão humana.
// ---------------------------------------------------------------------------------------------

export interface PriceSampleView {
  agencyCode: string;
  agencyName?: string | null;
  year: number;
  procurement: string;
  unitPrice: number;
  quantity?: number | null;
  url?: string | null;
}

const priceAlertWhere = (
  municipalityId: string,
  extra: Prisma.ProcurementWhereInput[] = [],
): Prisma.ProcurementItemWhereInput => ({
  priceStatus: "ABOVE",
  OR: [{ priceReview: null }, { priceReview: { not: "DISMISSED" } }],
  procurement: { municipalityId, ...visible, AND: extra },
});

const referenceSelect = {
  id: true,
  year: true,
  description: true,
  unit: true,
  sampleCount: true,
  agencyCount: true,
  median: true,
  q1: true,
  q3: true,
  sourceYears: true,
  sourceUrl: true,
  computedAt: true,
} as const;

function referenceView<
  T extends {
    median: Prisma.Decimal;
    q1: Prisma.Decimal;
    q3: Prisma.Decimal;
  },
>(r: T) {
  return { ...r, median: Number(r.median), q1: Number(r.q1), q3: Number(r.q3) };
}

export async function listPriceAlerts(f: { agency?: AgencyGroup; year?: number; page: number }) {
  const m = await getMunicipality();
  if (!m) return { rows: [], total: 0, pages: 1, years: [] as number[] };
  const extra: Prisma.ProcurementWhereInput[] = [];
  if (f.agency) extra.push(agencyGroupWhere(f.agency, await camaraNames(m.id)));
  const where: Prisma.ProcurementItemWhereInput = {
    ...priceAlertWhere(m.id, extra),
    ...(f.year ? { year: f.year } : {}),
  };
  const [rows, total, yearsRaw] = await Promise.all([
    prisma.procurementItem.findMany({
      where,
      orderBy: [{ pricePct: "desc" }, { id: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        lot: true,
        number: true,
        description: true,
        unit: true,
        quantity: true,
        awardedUnit: true,
        pricePct: true,
        year: true,
        priceReference: { select: referenceSelect },
        procurement: {
          select: { id: true, modality: true, processNumber: true, agency: true, object: true },
        },
      },
    }),
    prisma.procurementItem.count({ where }),
    prisma.procurementItem.groupBy({
      by: ["year"],
      where: priceAlertWhere(m.id),
      _count: { _all: true },
    }),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      quantity: num(r.quantity),
      awardedUnit: num(r.awardedUnit),
      pricePct: num(r.pricePct),
      priceReference: r.priceReference ? referenceView(r.priceReference) : null,
    })),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    years: yearsRaw
      .map((y) => y.year)
      .filter((y): y is number => y !== null)
      .sort((a, b) => b - a),
  };
}

/**
 * Diferença estimada dos itens acima da referência (destaque no topo de /licitacoes/precos), com os mesmos
 * filtros da lista. Soma (preço homologado − mediana) × quantidade licitada; item sem quantidade fica fora.
 */
export async function summarizePriceAlerts(f: { agency?: AgencyGroup; year?: number }) {
  const m = await getMunicipality();
  if (!m) return null;
  const extra: Prisma.ProcurementWhereInput[] = [];
  if (f.agency) extra.push(agencyGroupWhere(f.agency, await camaraNames(m.id)));
  const items = await prisma.procurementItem.findMany({
    where: { ...priceAlertWhere(m.id, extra), ...(f.year ? { year: f.year } : {}) },
    select: {
      quantity: true,
      awardedUnit: true,
      year: true,
      priceReference: { select: { median: true } },
    },
  });
  return summarizePriceExcess(
    items.map((i) => ({
      quantity: num(i.quantity),
      awardedUnit: num(i.awardedUnit),
      median: num(i.priceReference?.median),
      year: i.year,
    })),
  );
}

/** Quantos itens estão acima da referência (aviso no topo de /licitacoes). */
export async function countPriceAlerts() {
  const m = await getMunicipality();
  if (!m) return 0;
  return prisma.procurementItem.count({ where: priceAlertWhere(m.id) });
}

/** Itens de uma licitação, com a comparação de preço e as compras usadas como base. */
export async function getProcurementItems(procurementId: string) {
  const items = await prisma.procurementItem.findMany({
    where: { procurementId },
    orderBy: [{ lot: "asc" }, { number: "asc" }],
    select: {
      id: true,
      lot: true,
      number: true,
      description: true,
      unit: true,
      quantity: true,
      estimatedUnit: true,
      awardedUnit: true,
      result: true,
      priceStatus: true,
      pricePct: true,
      priceReview: true,
      priceReviewNote: true,
      priceReference: { select: { ...referenceSelect, samples: true } },
    },
  });
  return items.map((i) => ({
    ...i,
    quantity: num(i.quantity),
    estimatedUnit: num(i.estimatedUnit),
    awardedUnit: num(i.awardedUnit),
    pricePct: num(i.pricePct),
    alert: i.priceStatus === "ABOVE" && i.priceReview !== "DISMISSED",
    priceReference: i.priceReference
      ? {
          ...referenceView(i.priceReference),
          samples: (i.priceReference.samples as unknown as PriceSampleView[]) ?? [],
        }
      : null,
  }));
}
