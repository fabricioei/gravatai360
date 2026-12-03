/**
 * Referência de preço de itens de licitação.
 *
 * Metodologia (pública em /licitacoes/metodologia-precos):
 *  - Fonte: LicitaCon (TCE-RS), tabela de itens (item.csv) dos arquivos consolidados por ano, com o preço
 *    unitário homologado (VL_UNITARIO_HOMOLOGADO) de cada item.
 *  - Item equivalente: mesma descrição depois de normalizada (sem acentos, maiúsculas, pontuação e da
 *    expressão "conforme termo de referência/edital") E mesma unidade de medida normalizada.
 *  - Base de comparação: itens homologados por OUTROS órgãos do RS (os de Gravataí ficam de fora), no ano da
 *    licitação e no anterior. Itens desertos, fracassados, anulados ou revogados e itens de obra (com BDI)
 *    ficam de fora.
 *  - Referência: mediana dos preços unitários (resiste a valores extremos).
 *  - "Acima da referência": preço homologado em Gravataí pelo menos 25% acima da mediana, com no mínimo
 *    5 compras de pelo menos 3 órgãos diferentes e preços da base sem dispersão excessiva (3º quartil até
 *    3 vezes o 1º). Fora disso, o item não recebe alerta (amostra insuficiente ou não comparável).
 *
 * O alerta descreve uma diferença de preço. Não é prova nem indício de irregularidade: quantidade, marca,
 * especificação, prazo e local de entrega mudam o preço. Revisão humana pode ocultar comparações indevidas.
 */

export const PRICE_RULES = {
  /** Diferença mínima sobre a mediana para o alerta, em %. */
  minAbovePct: 25,
  minSamples: 5,
  minAgencies: 3,
  /** 3º quartil / 1º quartil máximo da base (acima disso, itens não são comparáveis). */
  maxSpread: 3,
  /** Descrição normalizada mais curta que isto é genérica demais para comparar. */
  minDescriptionLength: 12,
} as const;

export const PRICE_METHOD_VERSION = "licitacon-mediana-v1";

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Descrição comparável: sem acentos, pontuação e referências ao edital/termo de referência. */
export function normalizeItemDescription(text: string | null | undefined): string {
  return strip(text ?? "")
    .toLowerCase()
    .replace(
      /\(?\s*(conforme|de acordo com|segundo)\s+(o\s+|a\s+)?(termo de referencia|edital|anexo|projeto basico)[^)]*\)?/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const UNIT_ALIASES: Record<string, string> = {
  un: "UN",
  und: "UN",
  unid: "UN",
  unidade: "UN",
  unidades: "UN",
  ud: "UN",
  pc: "PC",
  pca: "PC",
  peca: "PC",
  kg: "KG",
  quilo: "KG",
  quilograma: "KG",
  g: "G",
  gr: "G",
  grama: "G",
  l: "L",
  lt: "L",
  litro: "L",
  ml: "ML",
  cx: "CX",
  caixa: "CX",
  pct: "PCT",
  pt: "PCT",
  pacote: "PCT",
  fr: "FR",
  frasco: "FR",
  cp: "COM",
  cpr: "COM",
  comp: "COM",
  com: "COM",
  comprimido: "COM",
  m: "M",
  metro: "M",
  m2: "M2",
  m3: "M3",
  h: "H",
  hr: "H",
  hora: "H",
  sv: "SV",
  serv: "SV",
  servico: "SV",
};

export function normalizeUnit(unit: string | null | undefined): string {
  const u = strip(unit ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return UNIT_ALIASES[u] ?? u.toUpperCase();
}

/** Unidades de preço global: não têm preço unitário comparável. */
const GLOBAL_UNITS = new Set(["VB", "GL", "GLOBAL", "VERBA", "LOTE", "SV", "MES", "ANO"]);

/** Chave do item equivalente, ou null quando o item não é comparável. */
export function priceKey(description: string | null | undefined, unit: string | null | undefined) {
  const d = normalizeItemDescription(description);
  const u = normalizeUnit(unit);
  if (d.length < PRICE_RULES.minDescriptionLength || !u || GLOBAL_UNITS.has(u)) return null;
  return `${d}|${u}`;
}

/** Item de obra/serviço de engenharia (com BDI) tem preço composto: fica fora da comparação. */
export function hasBdi(...values: (string | null | undefined)[]) {
  return values.some((v) => Number((v ?? "").replace(",", ".")) > 0);
}

/** Resultado do item no leiaute LicitaCon: D, F, N e R não têm preço homologado válido. */
export function isAwardedResult(code: string | null | undefined) {
  return !code || code === "A";
}

export interface PriceSample {
  /** CD_ORGAO no TCE-RS. */
  agencyCode: string;
  agencyName?: string | null;
  year: number;
  /** "<modalidade> <número>/<ano>" no LicitaCon. */
  procurement: string;
  unitPrice: number;
  quantity?: number | null;
  /** Link do LicitaCon Cidadão para conferir a compra, quando a fonte informa. */
  url?: string | null;
}

export interface PriceStats {
  samples: number;
  agencies: number;
  median: number;
  q1: number;
  q3: number;
  min: number;
  max: number;
}

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function priceStats(
  samples: Pick<PriceSample, "agencyCode" | "unitPrice">[],
): PriceStats | null {
  const values = samples
    .map((s) => s.unitPrice)
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  return {
    samples: values.length,
    agencies: new Set(samples.map((s) => s.agencyCode)).size,
    median: quantile(values, 0.5),
    q1: quantile(values, 0.25),
    q3: quantile(values, 0.75),
    min: values[0]!,
    max: values[values.length - 1]!,
  };
}

export type PriceComparisonStatus = "ABOVE" | "WITHIN" | "INSUFFICIENT" | "NOT_COMPARABLE";

export interface PriceComparison {
  status: PriceComparisonStatus;
  /** Diferença sobre a mediana, em % (positivo = acima). Null sem referência. */
  pct: number | null;
}

export function comparePrice(
  unitPrice: number | null | undefined,
  stats: PriceStats | null,
): PriceComparison {
  if (!stats || !unitPrice || unitPrice <= 0 || stats.median <= 0) {
    return { status: "INSUFFICIENT", pct: null };
  }
  const pct = Math.round((unitPrice / stats.median - 1) * 1000) / 10;
  if (stats.samples < PRICE_RULES.minSamples || stats.agencies < PRICE_RULES.minAgencies) {
    return { status: "INSUFFICIENT", pct };
  }
  if (stats.q1 <= 0 || stats.q3 / stats.q1 > PRICE_RULES.maxSpread) {
    return { status: "NOT_COMPARABLE", pct };
  }
  return { status: pct >= PRICE_RULES.minAbovePct ? "ABOVE" : "WITHIN", pct };
}

export const PRICE_SOURCE = {
  name: "LicitaCon, dados abertos do Tribunal de Contas do RS (TCE-RS)",
  url: "https://dados.tce.rs.gov.br/",
  consolidatedUrl: (year: number) =>
    `https://dados.tce.rs.gov.br/dados/licitacon/licitacao/ano/${year}.csv.zip`,
  /** Página do conjunto no catálogo (slug conferido no CKAN em 03/12/2026). */
  datasetUrl: (year: number) =>
    `https://dados.tce.rs.gov.br/dataset/licitacoes-consolidado-${year}`,
} as const;

export const PRICE_DISCLAIMER =
  "O alerta mostra uma diferença entre o preço pago e a mediana de compras do mesmo item por outros órgãos do RS. Não é prova nem indício de irregularidade: quantidade, marca, especificação, prazo e local de entrega mudam o preço. Confira o processo na fonte oficial.";

/** Item acima da referência, com o que entra na estimativa da diferença total. */
export type PriceExcessInput = {
  quantity: number | null;
  awardedUnit: number | null;
  median: number | null;
  year: number | null;
};

export type PriceExcessSummary = {
  /** Soma de (preço homologado − mediana) × quantidade dos itens que têm quantidade. */
  excess: number;
  /** Soma de preço homologado × quantidade, dos mesmos itens. */
  paid: number;
  /** Itens que entraram na soma. */
  counted: number;
  /** Itens acima da referência que ficaram fora por não terem quantidade (ou preço) na fonte. */
  missingQuantity: number;
  /** Anos das licitações que entraram na soma, em ordem crescente. */
  years: number[];
};

/**
 * Diferença estimada entre o valor homologado e o que custariam os mesmos itens pela mediana regional.
 * Só usa a quantidade informada na fonte: item sem quantidade positiva (ou sem preço/mediana) fica fora da
 * soma e é contado em `missingQuantity`. Itens com preço não acima da mediana não somam (nem descontam).
 * Valores em reais, arredondados ao centavo.
 */
export function summarizePriceExcess(items: PriceExcessInput[]): PriceExcessSummary {
  let excess = 0;
  let paid = 0;
  let counted = 0;
  let missingQuantity = 0;
  const years = new Set<number>();
  for (const it of items) {
    const ok =
      it.quantity !== null &&
      Number.isFinite(it.quantity) &&
      it.quantity > 0 &&
      it.awardedUnit !== null &&
      Number.isFinite(it.awardedUnit) &&
      it.median !== null &&
      Number.isFinite(it.median);
    if (!ok) {
      missingQuantity++;
      continue;
    }
    const diff = it.awardedUnit! - it.median!;
    if (diff <= 0) continue;
    excess += diff * it.quantity!;
    paid += it.awardedUnit! * it.quantity!;
    counted++;
    if (it.year !== null) years.add(it.year);
  }
  const cents = (v: number) => Math.round(v * 100) / 100;
  return {
    excess: cents(excess),
    paid: cents(paid),
    counted,
    missingQuantity,
    years: [...years].sort((a, b) => a - b),
  };
}
