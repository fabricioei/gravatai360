import { RGF_DEBT, debtSummary } from "./rgf";
import {
  RREO_COLUMNS,
  RREO_REVENUE_TOTAL,
  expenseByFunction,
  pivotRreo,
  type RreoRowInput,
} from "./rreo";

/*
 * Indicadores para comparar cidades a partir do fechamento anual no SICONFI. Os valores vêm da fonte; o único
 * cálculo nosso é a divisão pela população que o próprio SICONFI informa em cada linha ("por habitante").
 */
export interface CityMetrics {
  populacao: number | null;
  receita: number | null;
  impostos: number | null;
  saude: number | null;
  educacao: number | null;
  /** Nome da coluna do Anexo 02 usada para saúde e educação (liquidado, empenhado ou dotação). */
  despesaColuna: string | null;
  /** % da dívida consolidada líquida sobre a receita corrente líquida ajustada, informado no RGF. */
  dividaPct: number | null;
}

type Rows = (RreoRowInput & { populacao?: number | null })[];

function revenueValue(rows: Rows, codConta: string): number | null {
  const t = pivotRreo(rows.filter((r) => (r.rotulo ?? "Padrão") === "Padrão"));
  const col = t.columns.indexOf(RREO_COLUMNS.arrecadadoAteBimestre);
  const row = t.rows.find((r) => r.codConta === codConta);
  return col >= 0 && row ? (row.values[col] ?? null) : null;
}

export function cityMetrics(docs: { rreo01?: Rows; rreo02?: Rows; rgf02?: Rows }): CityMetrics {
  const pop = [docs.rreo01, docs.rreo02, docs.rgf02]
    .flatMap((d) => d ?? [])
    .map((r) => Number(r.populacao))
    .find((n) => Number.isFinite(n) && n > 0);
  const exp = docs.rreo02 ? expenseByFunction(docs.rreo02) : null;
  const fn = (name: string) =>
    exp?.functions.find((f) => f.conta.normalize("NFC") === name)?.values[exp.mainColumn] ?? null;
  const debt = docs.rgf02 ? debtSummary(docs.rgf02) : null;
  return {
    populacao: pop ?? null,
    receita: docs.rreo01 ? revenueValue(docs.rreo01, RREO_REVENUE_TOTAL) : null,
    impostos: docs.rreo01 ? revenueValue(docs.rreo01, "Impostos") : null,
    saude: fn("Saúde"),
    educacao: fn("Educação"),
    despesaColuna: exp ? exp.columns[exp.mainColumn]! : null,
    dividaPct: debt ? (debt.get(RGF_DEBT.pctDcl)?.values[debt.latest] ?? null) : null,
  };
}

/** Valor por habitante (arredondado a centavos), ou null se faltar valor ou população. */
export function perCapita(value: number | null, populacao: number | null): number | null {
  if (value === null || !populacao) return null;
  return Math.round((value / populacao) * 100) / 100;
}
