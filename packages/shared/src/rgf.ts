import { pivotRreo, type RreoRowInput } from "./rreo";

/*
 * Leitura do RGF (Relatório de Gestão Fiscal) para as páginas de Dívida e Servidores. Códigos de conta e nomes de
 * colunas conferidos na resposta real do SICONFI para Gravataí (2025, 3º quadrimestre, Anexos 01 e 02).
 * Nada é somado nem recalculado: percentuais e limites vêm da própria fonte.
 */
export const RGF_DEBT = {
  dc: "DividaConsolidada",
  dcl: "DividaConsolidadaLiquida",
  rcl: "RGF2ReceitaCorrenteLiquida",
  rclAjustada: "ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento",
  pctDc: "PercentualDaDCSobreARCL",
  pctDcl: "PercentualDaDCLSobreARCL",
  limiteSenado: "LimiteDefinidoPorResolucaoDoSenadoFederal",
  limiteAlerta: "LimiteDeAlerta",
} as const;

export const RGF_PERSONNEL = {
  bruta: "DespesaComPessoalBruta",
  ativo: "DespesaComPessoalAtivoBruta",
  inativos: "DespesaComPessoalInativoEPensionistasBruta",
  naoComputada: "DespesaComPessoalNaoComputada",
  liquida: "DespesaComPessoalLiquida",
  rcl: "ReceitaCorrenteLiquidaLimiteLegal",
} as const;

export const RGF_PREVIOUS_BALANCE = "SALDO DO EXERCÍCIO ANTERIOR";
export const RGF_PERSONNEL_TOTAL = "TOTAL (ÚLTIMOS 12 MESES) (a)";

export interface RgfLine {
  codConta: string | null;
  conta: string;
  /** Nome em maiúsculas na fonte = linha de total ou grupo. */
  group: boolean;
  /** Linha de percentual (formatar com %), pelo código da conta ou pelo nome. */
  percent: boolean;
  values: (number | null)[];
}

function isUpper(s: string) {
  const letters = s.replace(/\([^)]*\)/g, "");
  return letters === letters.toLocaleUpperCase("pt-BR") && /\p{L}/u.test(letters);
}

function lines(input: RreoRowInput[]) {
  const hasDefault = input.some((r) => r.rotulo === "Padrão");
  const table = pivotRreo(hasDefault ? input.filter((r) => r.rotulo === "Padrão") : input);
  return {
    columns: table.columns,
    lines: table.rows.map(
      (r): RgfLine => ({
        codConta: r.codConta,
        conta: r.conta,
        group: isUpper(r.conta),
        percent: (r.codConta ?? "").startsWith("Percentual") || /^%/.test(r.conta.trim()),
        values: r.values,
      }),
    ),
  };
}

export interface DebtSummary {
  columns: string[];
  /** Índice de "SALDO DO EXERCÍCIO ANTERIOR" (-1 se ausente). */
  previous: number;
  /** Índice da última coluna "Até o Nº Quadrimestre/Semestre" com algum valor. */
  latest: number;
  lines: RgfLine[];
  get(codConta: string): RgfLine | undefined;
}

/** Dívida consolidada (RGF Anexo 02). */
export function debtSummary(input: RreoRowInput[]): DebtSummary | null {
  const t = lines(input);
  const previous = t.columns.indexOf(RGF_PREVIOUS_BALANCE);
  let latest = -1;
  t.columns.forEach((c, i) => {
    if (
      /^Até o \dº (Quadrimestre|Semestre)$/i.test(c) &&
      t.lines.some((l) => l.values[i] !== null)
    ) {
      latest = i;
    }
  });
  if (latest < 0 || t.lines.length === 0) return null;
  const byCode = new Map(t.lines.filter((l) => l.codConta).map((l) => [l.codConta!, l]));
  return { ...t, previous, latest, get: (c) => byCode.get(c) };
}

export interface PersonnelSummary {
  /** Colunas mensais (<MR-11> … <MR>), na ordem publicada. */
  monthColumns: string[];
  columns: string[];
  /** Índice de "TOTAL (ÚLTIMOS 12 MESES) (a)". */
  total: number;
  /** Linhas da despesa (as que têm o total de 12 meses). */
  expense: RgfLine[];
  /** Demais linhas (receita corrente líquida, limites da LRF), com as colunas que usam. */
  limits: { line: RgfLine; columns: number[] }[];
  get(codConta: string): RgfLine | undefined;
}

/** Despesa com pessoal (RGF Anexo 01). */
export function personnelSummary(input: RreoRowInput[]): PersonnelSummary | null {
  const t = lines(input);
  const total = t.columns.indexOf(RGF_PERSONNEL_TOTAL);
  if (total < 0) return null;
  const monthColumns = t.columns.filter((c) => /^<MR(-\d+)?>$/.test(c));
  const monthIdx = new Set(monthColumns.map((c) => t.columns.indexOf(c)));
  const expense: RgfLine[] = [];
  const limits: PersonnelSummary["limits"] = [];
  for (const l of t.lines) {
    if (l.values[total] !== null) expense.push(l);
    else {
      const cols = l.values
        .map((v, i) => (v !== null && !monthIdx.has(i) ? i : -1))
        .filter((i) => i >= 0);
      if (cols.length > 0) limits.push({ line: l, columns: cols });
    }
  }
  const byCode = new Map(t.lines.filter((l) => l.codConta).map((l) => [l.codConta!, l]));
  return { monthColumns, columns: t.columns, total, expense, limits, get: (c) => byCode.get(c) };
}
