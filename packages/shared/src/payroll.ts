import { personnelSummary, RGF_PERSONNEL } from "./rgf";
import type { RreoRowInput } from "./rreo";

/*
 * Quanto custa a folha (página /folha e destaque da inicial).
 *
 * Duas fontes, sem misturar:
 *  1. Custo total com pessoal: RGF Anexo 01 da Prefeitura (co_poder=E) e da Câmara (co_poder=L), no SICONFI.
 *     "Despesa bruta com pessoal" = salários e vantagens + encargos patronais + aposentadorias e pensões (+ a
 *     terceirização que substitui servidor). A "média por mês" é o total dos últimos 12 meses dividido por 12;
 *     a divisão é nossa e é dita na página.
 *  2. Quanto cada cargo recebe: valores mensais fixados em lei ou decreto municipal, lidos no Portal de
 *     Legislação (CESPRO) em 03/12/2026. São valores-base, sem descontos (bruto). Gratificações, adicionais por
 *     tempo de serviço e outras vantagens individuais não entram, porque variam de pessoa para pessoa.
 *
 * Quando sair a tabela de 2027, atualize PAY_REFERENCE_YEAR, os valores e os links (decretos "FIXA TABELAS DE
 * REMUNERAÇÃO" de janeiro, índice "Agentes Políticos > Fixação de Subsídios" do CESPRO).
 */

const CESPRO = "https://gravatai.cespro.com.br/visualizarDiploma.php?cdMunicipio=7545";

export interface LegalSource {
  /** Como a norma é citada na página. */
  label: string;
  url: string;
}

export const PAY_SOURCES = {
  decretoAgentes: {
    label: "Decreto nº 23.891, de 08/01/2026",
    url: `${CESPRO}&cdDiploma=202623891&NroLei=23.891`,
  },
  decretoQuadro: {
    label: "Decreto nº 23.889, de 08/01/2026",
    url: `${CESPRO}&cdDiploma=202623889&NroLei=23.889`,
  },
  leiSubsidios: {
    label: "Lei nº 4.761, de 22/02/2024",
    url: `${CESPRO}&cdDiploma=20244761&NroLei=4.761`,
  },
  leiRevisaoCamara: {
    label: "Lei nº 5.003, de 18/12/2025",
    url: `${CESPRO}&cdDiploma=20255003&NroLei=5.003`,
  },
} satisfies Record<string, LegalSource>;

/** Ano a que os valores se referem (vigentes desde 1º de janeiro). */
export const PAY_REFERENCE_YEAR = 2026;
/** Data em que os textos foram conferidos no portal oficial. */
export const PAY_CHECKED_AT = "2026-12-03";

export type PayGroup = "politico" | "comissao" | "professor";

export interface PayStep {
  /** Padrão ou nível como publicado ("CC 1", "I-M"). */
  code: string;
  value: number;
}

export interface PayReference {
  id: string;
  group: PayGroup;
  role: string;
  /** Explicação curta do que o valor é. */
  note: string;
  /** Menor e maior valor mensal (iguais quando o cargo tem valor único). */
  min: number;
  max: number;
  /** Faixas publicadas, quando há mais de uma. */
  steps?: PayStep[];
  sources: LegalSource[];
  /** Quando o valor é uma conta sobre a norma (ex.: reajuste aplicado), a conta por extenso. */
  calculation?: string;
}

const CC_STEPS: PayStep[] = [
  { code: "CC 1", value: 2879.66 },
  { code: "CC 2", value: 3354.43 },
  { code: "CC 3", value: 4693.07 },
  { code: "CC 4", value: 4998.74 },
  { code: "CC 5", value: 6031.72 },
  { code: "CC 6", value: 6381.95 },
  { code: "CC 7", value: 8444.39 },
  { code: "CC 8", value: 10611.13 },
  { code: "CC 9", value: 10849.32 },
  { code: "CC 10", value: 12141.26 },
];

const PROFESSOR_STEPS: PayStep[] = [
  { code: "I-M", value: 2535.64 },
  { code: "II-M", value: 2763.85 },
  { code: "III-M", value: 3012.59 },
  { code: "IV-M", value: 3283.73 },
  { code: "V-M", value: 3579.26 },
];

/** Subsídio dos vereadores em 2025 (Lei 4.761/2024, art. 1º, IV) e a revisão de 2026 (Lei 5.003/2025, art. 3º). */
export const VEREADOR_SUBSIDIO_2025 = 14660.04;
export const VEREADOR_REVISAO_2026 = 0.0418;
const round2 = (v: number) => Math.round(v * 100) / 100;
export const VEREADOR_SUBSIDIO_2026 = round2(VEREADOR_SUBSIDIO_2025 * (1 + VEREADOR_REVISAO_2026));

export const PAY_REFERENCES: PayReference[] = [
  {
    id: "prefeito",
    group: "politico",
    role: "Prefeito",
    note: "Subsídio mensal, em parcela única.",
    min: 28936.07,
    max: 28936.07,
    sources: [PAY_SOURCES.decretoAgentes, PAY_SOURCES.leiSubsidios],
  },
  {
    id: "vice-prefeito",
    group: "politico",
    role: "Vice-prefeito",
    note: "Subsídio mensal, em parcela única.",
    min: 20255.24,
    max: 20255.24,
    sources: [PAY_SOURCES.decretoAgentes, PAY_SOURCES.leiSubsidios],
  },
  {
    id: "secretario",
    group: "politico",
    role: "Secretário municipal",
    note: "Subsídio mensal. O mesmo valor vale para o procurador-geral e o chefe de gabinete do prefeito.",
    min: 15272.83,
    max: 15272.83,
    sources: [PAY_SOURCES.decretoAgentes, PAY_SOURCES.leiSubsidios],
  },
  {
    id: "vereador",
    group: "politico",
    role: "Vereador",
    note: "Subsídio mensal. O presidente da Câmara recebe o mesmo valor. Faltas sem justificativa são descontadas.",
    min: VEREADOR_SUBSIDIO_2026,
    max: VEREADOR_SUBSIDIO_2026,
    sources: [PAY_SOURCES.leiSubsidios, PAY_SOURCES.leiRevisaoCamara],
    calculation:
      "R$ 14.660,04 fixados pela Lei 4.761/2024 para 2025, mais a revisão de 4,18% da Lei 5.003/2025 a partir de janeiro de 2026.",
  },
  {
    id: "cc",
    group: "comissao",
    role: "Cargo em comissão (CC)",
    note: "Vencimento básico mensal dos cargos de livre nomeação da Prefeitura, do CC 1 ao CC 10.",
    min: CC_STEPS[0]!.value,
    max: CC_STEPS[CC_STEPS.length - 1]!.value,
    steps: CC_STEPS,
    sources: [PAY_SOURCES.decretoAgentes],
  },
  {
    id: "professor",
    group: "professor",
    role: "Professor",
    note: "Vencimento básico mensal para 20 horas semanais (professor e professor de educação infantil), do nível I-M ao V-M do plano de carreira. É a única jornada que a tabela traz para o cargo.",
    min: PROFESSOR_STEPS[0]!.value,
    max: PROFESSOR_STEPS[PROFESSOR_STEPS.length - 1]!.value,
    steps: PROFESSOR_STEPS,
    sources: [PAY_SOURCES.decretoQuadro],
  },
];

export function payReference(id: string) {
  return PAY_REFERENCES.find((r) => r.id === id);
}

/** Quantas vezes `value` cabe em `base` (ex.: o subsídio do prefeito equivale a 11,4 vencimentos iniciais). */
export function timesOf(value: number, base: number) {
  if (!(base > 0)) return null;
  return Math.round((value / base) * 10) / 10;
}

export interface PayrollCost {
  exercicio: number;
  periodo: number;
  periodicidade: "Q" | "S";
  /** Total dos últimos 12 meses, como publicado. */
  total12: number;
  /** total12 / 12 (conta nossa). */
  monthlyAverage: number;
  /** Partes do total dos 12 meses, quando publicadas. */
  ativo: number | null;
  inativos: number | null;
  encargos: number | null;
  /** Percentual da despesa total com pessoal sobre a receita corrente líquida ajustada e limite máximo. */
  percentRcl: number | null;
  limitPercent: number | null;
}

/** Custo com pessoal de um RGF Anexo 01 (Prefeitura ou Câmara). Null se faltar o total de 12 meses. */
export function payrollCost(
  doc: {
    exercicio: number;
    periodo: number;
    periodicidade: "Q" | "S";
    rows: RreoRowInput[];
  } | null,
): PayrollCost | null {
  if (!doc) return null;
  const s = personnelSummary(doc.rows);
  if (!s) return null;
  const at = (cod: string) => s.get(cod)?.values[s.total] ?? null;
  const total12 = at(RGF_PERSONNEL.bruta);
  if (total12 === null) return null;
  const pct = (cod: string) => {
    const line = s.get(cod);
    if (!line) return null;
    const i = s.columns.findIndex((c) => c.startsWith("%"));
    return i >= 0 ? (line.values[i] ?? null) : null;
  };
  return {
    exercicio: doc.exercicio,
    periodo: doc.periodo,
    periodicidade: doc.periodicidade,
    total12,
    monthlyAverage: Math.round((total12 / 12) * 100) / 100,
    ativo: at(RGF_PERSONNEL.ativo),
    inativos: at(RGF_PERSONNEL.inativos),
    encargos: at("ObrigacoesPatronais"),
    percentRcl: pct("DespesaComPessoalTotal"),
    limitPercent: pct("LimiteMaximoDespesaComPessoalTotal"),
  };
}
