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
