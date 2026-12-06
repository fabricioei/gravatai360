import "server-only";
import { prisma } from "@g360/database";
import {
  DCA_ANEXO_RECEITAS,
  RGF_DEBT,
  cityMetrics,
  dcaPopulation,
  debtSummary,
  expenseByFunction,
  dcaTax,
  type CityMetrics,
  type DcaRowInput,
  type RreoRowInput,
} from "@g360/shared";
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

/*
 * RGF (Relatório de Gestão Fiscal): documentos "rgf:<exercício>:<período>:<anexo>" (Prefeitura) e
 * "rgf-camara:<exercício>:<período>:<anexo>" (Câmara, só o Anexo 01).
 */
export type RgfPrefix = "rgf" | "rgf-camara";
export const RGF_ANEXO_PESSOAL = "RGF-Anexo 01";
export const RGF_ANEXO_DIVIDA = "RGF-Anexo 02";

export interface RgfDoc extends RreoDoc {
  /** "Q" = quadrimestre, "S" = semestre. */
  periodicidade: "Q" | "S";
}

export async function listRgfPeriods(anexo: string, prefix: RgfPrefix = "rgf") {
  const m = await getMunicipality();
  if (!m) return [];
  const docs = await prisma.sourceDocument.findMany({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: { startsWith: `${prefix}:`, endsWith: `:${anexo}` },
      status: { not: "ARCHIVED" },
    },
    select: { externalId: true },
  });
  const re = new RegExp(`^${prefix}:(\\d{4}):(\\d):(.+)$`);
  return docs
    .map((d) => re.exec(d.externalId))
    .filter((x): x is RegExpExecArray => x !== null && x[3] === anexo)
    .map((x) => ({ exercicio: Number(x[1]), periodo: Number(x[2]) }))
    .sort((a, b) => b.exercicio - a.exercicio || b.periodo - a.periodo);
}

export async function getRgf(
  exercicio: number,
  periodo: number,
  anexo: string,
  prefix: RgfPrefix = "rgf",
) {
  const m = await getMunicipality();
  if (!m) return null;
  const d = await prisma.sourceDocument.findFirst({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: `${prefix}:${exercicio}:${periodo}:${anexo}`,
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
export async function pickRgf(anexo: string, wanted?: string, prefix: RgfPrefix = "rgf") {
  const periods = await listRgfPeriods(anexo, prefix).catch(() => []);
  const m = /^(\d{4})-(\d)$/.exec(wanted ?? "");
  const current =
    (m && periods.find((p) => p.exercicio === +m[1]! && p.periodo === +m[2]!)) || periods[0];
  const doc = current ? await getRgf(current.exercicio, current.periodo, anexo, prefix) : null;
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

/* Comparar cidades: documentos "cmp:<ibge>:<exercício>:<anexo>" do coletor siconfi.comparativo. */
export interface ComparisonCity {
  ibge: string;
  nome: string;
  exercicio: number;
  docs: Partial<Record<"rreo01" | "rreo02" | "rgf02", { rows: RreoRowInput[]; url: string }>>;
  collectedAt: Date;
}

const CMP_KEY: Record<string, "rreo01" | "rreo02" | "rgf02"> = {
  "RREO-Anexo 01": "rreo01",
  "RREO-Anexo 02": "rreo02",
  "RGF-Anexo 02": "rgf02",
};

/** Cidades do exercício mais recente coletado (ou do pedido). */
export async function getComparison(wantedYear?: number) {
  const m = await getMunicipality();
  if (!m) return { years: [], cities: [] as ComparisonCity[] };
  const docs = await prisma.sourceDocument.findMany({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: { startsWith: "cmp:" },
      status: { not: "ARCHIVED" },
    },
    select: { externalId: true, rawData: true, url: true, collectedAt: true },
  });
  const parsed = docs
    .map((d) => ({ d, k: /^cmp:(\d{7}):(\d{4}):(.+)$/.exec(d.externalId) }))
    .filter((x): x is { d: (typeof docs)[number]; k: RegExpExecArray } => x.k !== null);
  const years = [...new Set(parsed.map((x) => Number(x.k[2])))].sort((a, b) => b - a);
  const year = wantedYear && years.includes(wantedYear) ? wantedYear : years[0];
  const byCity = new Map<string, ComparisonCity>();
  for (const { d, k } of parsed) {
    if (Number(k[2]) !== year) continue;
    const slot = CMP_KEY[k[3]!];
    if (!slot) continue;
    const raw = d.rawData as { nome?: string; rows?: RreoRowInput[] } | null;
    const city = byCity.get(k[1]!) ?? {
      ibge: k[1]!,
      nome: raw?.nome ?? k[1]!,
      exercicio: Number(k[2]),
      docs: {},
      collectedAt: d.collectedAt,
    };
    city.docs[slot] = { rows: Array.isArray(raw?.rows) ? raw.rows : [], url: d.url };
    if (d.collectedAt > city.collectedAt) city.collectedAt = d.collectedAt;
    byCity.set(k[1]!, city);
  }
  return { years, cities: [...byCity.values()] };
}

/* DCA (Declaração de Contas Anuais): documentos "dca:<exercício>:<anexo>" do coletor siconfi.dca. */
export interface DcaDoc {
  exercicio: number;
  url: string;
  collectedAt: Date;
  rows: DcaRowInput[];
}

export async function listDca(anexo = DCA_ANEXO_RECEITAS): Promise<DcaDoc[]> {
  const m = await getMunicipality();
  if (!m) return [];
  const docs = await prisma.sourceDocument.findMany({
    where: {
      municipalityId: m.id,
      source: { slug: "siconfi" },
      externalId: { startsWith: "dca:", endsWith: `:${anexo}` },
      status: { not: "ARCHIVED" },
    },
    select: { externalId: true, url: true, collectedAt: true, rawData: true },
  });
  return docs
    .map((d) => {
      const k = /^dca:(\d{4}):(.+)$/.exec(d.externalId);
      if (!k || k[2] !== anexo) return null;
      const raw = d.rawData as { rows?: DcaRowInput[] } | null;
      return {
        exercicio: Number(k[1]),
        url: d.url,
        collectedAt: d.collectedAt,
        rows: Array.isArray(raw?.rows) ? raw.rows : [],
      };
    })
    .filter((d): d is DcaDoc => d !== null)
    .sort((a, b) => b.exercicio - a.exercicio);
}

/**
 * Série anual de Gravataí para /indicadores. Para cada exercício encerrado usa: RREO do 6º bimestre (Anexos 01 e
 * 02; do coletor siconfi.rreo ou, na falta, do comparativo), RGF do último período (Anexo 02) e DCA Anexo I-C.
 * Valores nominais, como publicados.
 */
export interface IndicatorYear {
  exercicio: number;
  metrics: CityMetrics;
  iss: number | null;
  iptu: number | null;
  itbi: number | null;
  populacao: number | null;
  sources: { label: string; url: string }[];
}

export async function getIndicatorSeries(): Promise<IndicatorYear[]> {
  const m = await getMunicipality();
  if (!m) return [];
  const [docs, dca] = await Promise.all([
    prisma.sourceDocument.findMany({
      where: {
        municipalityId: m.id,
        source: { slug: "siconfi" },
        status: { not: "ARCHIVED" },
        OR: [
          { externalId: { startsWith: "rreo:", contains: ":6:" } },
          { externalId: { startsWith: "rgf:", endsWith: ":RGF-Anexo 02" } },
          { externalId: { startsWith: `cmp:${m.ibgeCode}:` } },
        ],
      },
      select: { externalId: true, url: true, rawData: true },
    }),
    listDca(),
  ]);
  type Slot = { rows: RreoRowInput[]; url: string; periodo?: number };
  const byYear = new Map<number, { rreo01?: Slot; rreo02?: Slot; rgf02?: Slot }>();
  const put = (y: number, k: "rreo01" | "rreo02" | "rgf02", s: Slot, prefer: boolean) => {
    const e = byYear.get(y) ?? {};
    const cur = e[k];
    if (!cur || prefer || (s.periodo ?? 0) > (cur.periodo ?? 0)) e[k] = s;
    byYear.set(y, e);
  };
  for (const d of docs) {
    const raw = d.rawData as { rows?: RreoRowInput[] } | null;
    const rows = Array.isArray(raw?.rows) ? raw.rows : [];
    let k: RegExpExecArray | null;
    if ((k = /^rreo:(\d{4}):6:(RREO-Anexo 0[12])$/.exec(d.externalId))) {
      put(+k[1]!, k[2] === "RREO-Anexo 01" ? "rreo01" : "rreo02", { rows, url: d.url }, true);
    } else if ((k = /^rgf:(\d{4}):(\d):RGF-Anexo 02$/.exec(d.externalId))) {
      put(+k[1]!, "rgf02", { rows, url: d.url, periodo: +k[2]! + 10 }, false);
    } else if ((k = /^cmp:\d{7}:(\d{4}):(.+)$/.exec(d.externalId))) {
      const slot = CMP_KEY[k[2]!];
      if (slot && !byYear.get(+k[1]!)?.[slot]) put(+k[1]!, slot, { rows, url: d.url }, false);
    }
  }
  const years = new Set([...byYear.keys(), ...dca.map((d) => d.exercicio)]);
  return [...years]
    .sort((a, b) => b - a)
    .map((exercicio) => {
      const e = byYear.get(exercicio) ?? {};
      const metrics = cityMetrics({
        rreo01: e.rreo01?.rows,
        rreo02: e.rreo02?.rows,
        rgf02: e.rgf02?.rows,
      });
      const dDoc = dca.find((d) => d.exercicio === exercicio);
      const sources: { label: string; url: string }[] = [];
      if (e.rreo01) sources.push({ label: "RREO Anexo 01", url: e.rreo01.url });
      if (e.rreo02) sources.push({ label: "RREO Anexo 02", url: e.rreo02.url });
      if (e.rgf02) sources.push({ label: "RGF Anexo 02", url: e.rgf02.url });
      if (dDoc) sources.push({ label: "DCA Anexo I-C", url: dDoc.url });
      return {
        exercicio,
        metrics,
        iss: dDoc ? (dcaTax(dDoc.rows, "iss")?.bruta ?? null) : null,
        iptu: dDoc ? (dcaTax(dDoc.rows, "iptu")?.bruta ?? null) : null,
        itbi: dDoc ? (dcaTax(dDoc.rows, "itbi")?.bruta ?? null) : null,
        populacao: metrics.populacao ?? (dDoc ? dcaPopulation(dDoc.rows) : null),
        sources,
      };
    });
}

/**
 * Números da inicial ("Contas da cidade"), lidos direto dos relatórios oficiais já coletados: despesa do último
 * RREO Anexo 02, dívida do último RGF Anexo 02 e IPTU/ISS da última DCA. Nenhum valor é estimado; o que faltar
 * na fonte não aparece. Substitui a antiga tabela `indicators`, que nenhum coletor preenche.
 */
export interface HomeFigure {
  key: string;
  label: string;
  value: number;
  unit: "BRL";
  /** Linha curta abaixo do número (período ou contexto, sempre da fonte). */
  detail: string;
  href: string;
  source: { label: string; url: string };
}

const ordinal = (n: number) => `${n}º`;

export async function getHomeFigures(): Promise<HomeFigure[]> {
  const [expense, debt, dca] = await Promise.all([
    pickRreo(RREO_ANEXO_FUNCOES).catch(() => ({ doc: null })),
    pickRgf(RGF_ANEXO_DIVIDA).catch(() => ({ doc: null })),
    listDca().catch(() => [] as DcaDoc[]),
  ]);
  const out: HomeFigure[] = [];

  const e = expense.doc ? expenseByFunction(expense.doc.rows) : null;
  const spent = e?.total?.values[e.mainColumn] ?? null;
  if (expense.doc && e && spent !== null && spent > 0) {
    const top = e.functions[0];
    const col = e.columns[e.mainColumn] ?? "";
    const verb = /LIQUIDADAS/i.test(col)
      ? "gasto"
      : /EMPENHADAS/i.test(col)
        ? "empenhado"
        : "orçado";
    out.push({
      key: "despesa",
      label:
        verb === "gasto"
          ? "Já gasto no ano"
          : verb === "empenhado"
            ? "Já empenhado no ano"
            : "Orçado no ano",
      value: spent,
      unit: "BRL",
      detail:
        (verb === "orçado"
          ? `Dotação atualizada de ${expense.doc.exercicio}`
          : `${verb === "gasto" ? "Liquidado" : "Empenhado"} até o ${ordinal(expense.doc.periodo)} bimestre de ${expense.doc.exercicio}`) +
        (top && (top.values[e.mainColumn] ?? 0) > 0 ? ` · maior área: ${top.conta}` : ""),
      href: "/transparencia/despesas",
      source: { label: "RREO Anexo 02", url: expense.doc.url },
    });
  }

  const d = debt.doc ? debtSummary(debt.doc.rows) : null;
  const dcl = d?.get(RGF_DEBT.dcl)?.values[d.latest] ?? null;
  if (debt.doc && d && dcl !== null) {
    const pct = d.get(RGF_DEBT.pctDcl)?.values[d.latest] ?? null;
    const unit = debt.doc.periodicidade === "S" ? "semestre" : "quadrimestre";
    out.push({
      key: "divida",
      label: "Dívida líquida",
      value: dcl,
      unit: "BRL",
      detail:
        `Até o ${ordinal(debt.doc.periodo)} ${unit} de ${debt.doc.exercicio}` +
        (pct !== null
          ? ` · ${pct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% da receita corrente líquida`
          : ""),
      href: "/transparencia/dividas",
      source: { label: "RGF Anexo 02", url: debt.doc.url },
    });
  }

  const last = dca[0];
  if (last) {
    for (const [tax, href] of [
      ["iptu", "/impostos/iptu"],
      ["iss", "/impostos/iss"],
    ] as const) {
      const v = dcaTax(last.rows, tax)?.bruta ?? null;
      if (v === null || v <= 0) continue;
      out.push({
        key: tax,
        label: `${tax.toUpperCase()} arrecadado`,
        value: v,
        unit: "BRL",
        detail: `Ano de ${last.exercicio}, receita bruta`,
        href,
        source: { label: "DCA Anexo I-C", url: last.url },
      });
    }
  }
  return out;
}
