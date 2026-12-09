import "server-only";
import { prisma } from "@g360/database";
import { getMunicipality } from "./data";

export interface IbgeFigure {
  key: string;
  label: string;
  unit: string;
  year: number;
  value: number;
  sourceUrl: string;
}

export interface IbgeOverview {
  /** Último valor publicado de cada indicador, na ordem de exibição. */
  latest: IbgeFigure[];
  /** Estimativas de população por ano (mais recente primeiro). */
  populationByYear: { year: number; value: number }[];
}

const ORDER = [
  "ibge.populacao.estimativa",
  "ibge.populacao.censo",
  "ibge.area",
  "ibge.densidade",
  "ibge.pib",
];

/** Indicadores oficiais do IBGE gravados pelo coletor ibge.agregados (só os publicados). */
export async function getIbgeOverview(): Promise<IbgeOverview | null> {
  const m = await getMunicipality();
  if (!m) return null;
  const rows = await prisma.indicator.findMany({
    where: { municipalityId: m.id, key: { in: ORDER }, status: "PUBLISHED" },
    orderBy: { periodStart: "desc" },
    select: { key: true, label: true, unit: true, value: true, periodStart: true, sourceUrl: true },
  });
  if (rows.length === 0) return null;
  const latest = new Map<string, IbgeFigure>();
  const populationByYear: { year: number; value: number }[] = [];
  for (const r of rows) {
    const fig = {
      key: r.key,
      label: r.label,
      unit: r.unit,
      year: r.periodStart.getUTCFullYear(),
      value: Number(r.value),
      sourceUrl: r.sourceUrl,
    };
    if (!latest.has(r.key)) latest.set(r.key, fig);
    if (r.key === "ibge.populacao.estimativa") {
      populationByYear.push({ year: fig.year, value: fig.value });
    }
  }
  return {
    latest: ORDER.flatMap((k) => (latest.has(k) ? [latest.get(k)!] : [])),
    populationByYear,
  };
}
