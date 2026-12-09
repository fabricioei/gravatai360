/**
 * Organiza as linhas oficiais do RREO (SICONFI) em tabela: uma linha por conta e uma coluna por
 * "coluna" informada na fonte, na ordem em que aparecem. Não interpreta, soma nem renomeia nada.
 */
export interface RreoRowInput {
  rotulo?: string | null;
  coluna: string;
  cod_conta?: string | null;
  conta: string;
  valor: number | null;
}

export interface RreoTable {
  columns: string[];
  rows: { rotulo: string; conta: string; codConta: string | null; values: (number | null)[] }[];
}

export function pivotRreo(input: RreoRowInput[]): RreoTable {
  const columns: string[] = [];
  const colIndex = new Map<string, number>();
  const rows: RreoTable["rows"] = [];
  const rowIndex = new Map<string, number>();
  for (const r of input) {
    if (!colIndex.has(r.coluna)) {
      colIndex.set(r.coluna, columns.length);
      columns.push(r.coluna);
    }
  }
  for (const r of input) {
    const rotulo = r.rotulo ?? "";
    const key = `${rotulo}\u0000${r.cod_conta ?? ""}\u0000${r.conta}`;
    let i = rowIndex.get(key);
    if (i === undefined) {
      i = rows.length;
      rowIndex.set(key, i);
      rows.push({
        rotulo,
        conta: r.conta,
        codConta: r.cod_conta ?? null,
        values: columns.map(() => null),
      });
    }
    rows[i]!.values[colIndex.get(r.coluna)!] =
      r.valor === null || r.valor === undefined ? null : Number(r.valor);
  }
  return { columns, rows };
}

/** CSV (separador ;, padrão brasileiro de planilhas) com as linhas oficiais, sem transformação. */
export function rreoToCsv(input: RreoRowInput[]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const header = ["rotulo", "cod_conta", "conta", "coluna", "valor"];
  return [
    header.join(";"),
    ...input.map((r) => [r.rotulo, r.cod_conta, r.conta, r.coluna, r.valor].map(esc).join(";")),
  ].join("\r\n");
}

/*
 * Leitura do RREO para as páginas de Receitas e Gastos. Os nomes de colunas e os códigos de conta abaixo foram
 * conferidos na resposta real do SICONFI para Gravataí (exercício 2025, 6º bimestre, Anexos 01 e 02).
 * Nada é somado nem recalculado: os percentuais vêm da própria fonte.
 */
export const RREO_COLUMNS = {
  previsaoInicial: "PREVISÃO INICIAL",
  previsaoAtualizada: "PREVISÃO ATUALIZADA (a)",
  arrecadadoBimestre: "No Bimestre (b)",
  arrecadadoAteBimestre: "Até o Bimestre (c)",
  percentualAteBimestre: "% (c/a)",
  dotacaoInicial: "DOTAÇÃO INICIAL",
  dotacaoAtualizada: "DOTAÇÃO ATUALIZADA (a)",
} as const;

export const RREO_REVENUE_TOTAL = "ReceitasExcetoIntraOrcamentarias";

/** As 28 funções de governo da classificação funcional (Portaria MOG nº 42/1999, Anexo). */
export const BUDGET_FUNCTIONS = [
  "Legislativa",
  "Judiciária",
  "Essencial à Justiça",
  "Administração",
  "Defesa Nacional",
  "Segurança Pública",
  "Relações Exteriores",
  "Assistência Social",
  "Previdência Social",
  "Saúde",
  "Trabalho",
  "Educação",
  "Cultura",
  "Direitos da Cidadania",
  "Urbanismo",
  "Habitação",
  "Saneamento",
  "Gestão Ambiental",
  "Ciência e Tecnologia",
  "Agricultura",
  "Organização Agrária",
  "Indústria",
  "Comércio e Serviços",
  "Comunicações",
  "Energia",
  "Transporte",
  "Desporto e Lazer",
  "Encargos Especiais",
] as const;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
const FUNCTION_KEYS = new Set(BUDGET_FUNCTIONS.map(fold));

export function isBudgetFunction(conta: string): boolean {
  return FUNCTION_KEYS.has(fold(conta));
}

export interface RevenueLine {
  codConta: string | null;
  conta: string;
  /** 0 = total, 1 = grupo (nome em maiúsculas na fonte), 2 = detalhe. */
  level: 0 | 1 | 2;
  previsto: number | null;
  arrecadado: number | null;
  /** "% (c/a)" informado pela fonte. */
  percentual: number | null;
}

function isUpper(s: string) {
  return s === s.toLocaleUpperCase("pt-BR") && /\p{L}/u.test(s);
}

/** Linhas de receita do Anexo 01 (as que têm previsão), na ordem publicada. */
export function revenueLines(input: RreoRowInput[]): {
  total: RevenueLine | null;
  lines: RevenueLine[];
} {
  const hasDefault = input.some((r) => r.rotulo === "Padrão");
  const table = pivotRreo(hasDefault ? input.filter((r) => r.rotulo === "Padrão") : input);
  const col = (name: string) => table.columns.indexOf(name);
  const iPrev = col(RREO_COLUMNS.previsaoAtualizada);
  const iArr = col(RREO_COLUMNS.arrecadadoAteBimestre);
  const iPct = col(RREO_COLUMNS.percentualAteBimestre);
  if (iPrev < 0) return { total: null, lines: [] };
  const lines: RevenueLine[] = [];
  let total: RevenueLine | null = null;
  for (const r of table.rows) {
    const previsto = r.values[iPrev] ?? null;
    const arrecadado = iArr >= 0 ? (r.values[iArr] ?? null) : null;
    if (previsto === null && arrecadado === null) continue;
    const line: RevenueLine = {
      codConta: r.codConta,
      conta: r.conta,
      level: r.codConta === RREO_REVENUE_TOTAL ? 0 : isUpper(r.conta) ? 1 : 2,
      previsto,
      arrecadado,
      percentual: iPct >= 0 ? (r.values[iPct] ?? null) : null,
    };
    if (line.level === 0 && !total) total = line;
    else lines.push(line);
  }
  return { total, lines };
}

/*
 * Linhas do Anexo 01 que somam outras: receitas correntes/de capital, subtotal, total, déficit/superávit e saldos
 * de exercícios anteriores (nomes reais do SICONFI, p. ex. "TOTAL COM DÉFICIT (VII) = (V + VI)"). Mostrá-las
 * como fontes de dinheiro repetiria o mesmo valor várias vezes.
 */
const REVENUE_AGGREGATE =
  /^RECEITAS (CORRENTES|DE CAPITAL)\b|\bSUBTOTAL\b|\bTOTAL\b|D[ÉE]FICIT|SUPER[ÁA]VIT|SALDOS? DE EXERC[ÍI]CIOS|INTRA-OR[ÇC]AMENT[ÁA]RIAS|=/i;

/**
 * Principais fontes de receita (grupos do relatório, sem linhas que somam outras), da maior para a menor
 * arrecadação. Se o relatório só trouxer os agregados (correntes/de capital), usa esses.
 */
export function revenueSources(lines: RevenueLine[], max = 5): RevenueLine[] {
  const level1 = lines.filter((l) => l.level === 1 && (l.arrecadado ?? 0) > 0);
  const detailed = level1.filter((l) => !REVENUE_AGGREGATE.test(l.conta));
  const fallback = level1.filter((l) => /^RECEITAS (CORRENTES|DE CAPITAL)\b/i.test(l.conta));
  // O mesmo grupo aparece de novo nas receitas intraorçamentárias ("Contribuições" duas vezes):
  // junta pelo nome, somando previsto e arrecadado.
  const merged = new Map<string, RevenueLine>();
  for (const l of detailed.length > 0 ? detailed : fallback) {
    const key = l.conta.trim().toLocaleLowerCase("pt-BR");
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, { ...l });
      continue;
    }
    const previsto = (prev.previsto ?? 0) + (l.previsto ?? 0) || null;
    const arrecadado = (prev.arrecadado ?? 0) + (l.arrecadado ?? 0);
    merged.set(key, {
      ...prev,
      previsto,
      arrecadado,
      percentual: previsto ? (arrecadado / previsto) * 100 : null,
    });
  }
  return [...merged.values()]
    .sort((a, b) => (b.arrecadado ?? 0) - (a.arrecadado ?? 0))
    .slice(0, max);
}

export interface ExpenseFunction {
  conta: string;
  values: (number | null)[];
  subfunctions: { conta: string; values: (number | null)[] }[];
}

export interface ExpenseByFunction {
  rotulo: string;
  columns: string[];
  /** Coluna usada para ordenar e para as barras: liquidado, empenhado ou dotação, nessa ordem. */
  mainColumn: number;
  total: { conta: string; values: (number | null)[] } | null;
  functions: ExpenseFunction[];
}

/** Despesas por função e subfunção (Anexo 02), do primeiro grupo de linhas publicado. */
export function expenseByFunction(input: RreoRowInput[]): ExpenseByFunction | null {
  if (input.length === 0) return null;
  const rotulo = input[0]!.rotulo ?? "";
  const table = pivotRreo(input.filter((r) => (r.rotulo ?? "") === rotulo));
  const pick = (re: RegExp) => table.columns.findIndex((c) => re.test(c));
  let mainColumn = pick(/LIQUIDADAS AT[ÉE] O BIMESTRE/i);
  if (mainColumn < 0) mainColumn = pick(/EMPENHADAS AT[ÉE] O BIMESTRE/i);
  if (mainColumn < 0) mainColumn = table.columns.indexOf(RREO_COLUMNS.dotacaoAtualizada);
  if (mainColumn < 0) return null;
  let total: ExpenseByFunction["total"] = null;
  const functions: ExpenseFunction[] = [];
  for (const r of table.rows) {
    if (isBudgetFunction(r.conta)) {
      functions.push({ conta: r.conta, values: r.values, subfunctions: [] });
    } else if (functions.length === 0) {
      total ??= { conta: r.conta, values: r.values };
    } else {
      functions[functions.length - 1]!.subfunctions.push({ conta: r.conta, values: r.values });
    }
  }
  functions.sort((a, b) => (b.values[mainColumn] ?? 0) - (a.values[mainColumn] ?? 0));
  return { rotulo, columns: table.columns, mainColumn, total, functions };
}
