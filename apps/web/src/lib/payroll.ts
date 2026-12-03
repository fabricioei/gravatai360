import { payrollCost, type PayrollCost } from "@g360/shared";
import { RGF_ANEXO_PESSOAL, getRgf, pickRgf, type RgfDoc } from "@/lib/budget";

export interface PayrollOverview {
  prefeitura: { cost: PayrollCost; doc: RgfDoc } | null;
  camara: { cost: PayrollCost; doc: RgfDoc } | null;
  /** Soma das médias mensais, só quando os dois relatórios são do mesmo período. */
  monthlyTotal: number | null;
  samePeriod: boolean;
}

/**
 * Custo com pessoal da Prefeitura e da Câmara (RGF Anexo 01). Usa o período mais recente da Prefeitura e o mesmo
 * período da Câmara; se a Câmara ainda não tiver esse período, usa o mais recente dela e não soma os dois.
 */
export async function getPayrollOverview(): Promise<PayrollOverview> {
  const { doc: pm } = await pickRgf(RGF_ANEXO_PESSOAL).catch(() => ({ doc: null }));
  let cm = pm
    ? await getRgf(pm.exercicio, pm.periodo, RGF_ANEXO_PESSOAL, "rgf-camara").catch(() => null)
    : null;
  if (!cm) {
    cm = (await pickRgf(RGF_ANEXO_PESSOAL, undefined, "rgf-camara").catch(() => ({ doc: null })))
      .doc;
  }
  const pc = payrollCost(pm);
  const cc = payrollCost(cm);
  const prefeitura = pm && pc ? { cost: pc, doc: pm } : null;
  const camara = cm && cc ? { cost: cc, doc: cm } : null;
  const samePeriod =
    !!prefeitura &&
    !!camara &&
    prefeitura.cost.exercicio === camara.cost.exercicio &&
    prefeitura.cost.periodo === camara.cost.periodo;
  const monthlyTotal = samePeriod
    ? Math.round((prefeitura!.cost.monthlyAverage + camara!.cost.monthlyAverage) * 100) / 100
    : null;
  return { prefeitura, camara, monthlyTotal, samePeriod };
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "12 meses até dezembro de 2025": o RGF acumula os 12 meses até o fim do período. */
export function periodLabel(c: Pick<PayrollCost, "exercicio" | "periodo" | "periodicidade">) {
  const months = c.periodicidade === "S" ? 6 : 4;
  return `12 meses até ${MONTHS[c.periodo * months - 1]} de ${c.exercicio}`;
}
