/*
 * DCA-Anexo I-C (receita realizada por natureza) do SICONFI. Códigos e colunas conferidos na resposta real de
 * Gravataí (2024) em 03/12/2026. Os valores são exibidos como publicados; não somamos nem descontamos deduções.
 */
export const DCA_ANEXO_RECEITAS = "DCA-Anexo I-C";
export const DCA_GROSS = "Receitas Brutas Realizadas";

export const DCA_TAXES = {
  iss: {
    codConta: "RO1.1.1.4.51.1.0",
    label: "ISS",
    name: "Imposto sobre Serviços de Qualquer Natureza (ISSQN)",
  },
  iptu: {
    codConta: "RO1.1.1.2.50.0.0",
    label: "IPTU",
    name: "Imposto sobre a Propriedade Predial e Territorial Urbana",
  },
  itbi: {
    codConta: "RO1.1.1.2.53.0.0",
    label: "ITBI",
    name: "Imposto sobre a Transmissão de Bens Imóveis (ITBI)",
  },
} as const;
export type DcaTax = keyof typeof DCA_TAXES;

export interface DcaRowInput {
  exercicio?: number;
  rotulo?: string | null;
  coluna: string;
  cod_conta?: string | null;
  conta: string;
  valor: number | null;
  populacao?: number | null;
}

export interface DcaTaxLine {
  /** Nome da conta como publicado. */
  conta: string;
  /** Receita bruta realizada no ano. */
  bruta: number | null;
  /** Deduções publicadas, coluna por coluna (ex.: "Outras Deduções da Receita"). */
  deducoes: { coluna: string; valor: number }[];
}

/** Linha de um imposto no Anexo I-C; null se a conta não estiver no documento. */
export function dcaTax(rows: DcaRowInput[], tax: DcaTax): DcaTaxLine | null {
  const code = DCA_TAXES[tax].codConta;
  const mine = rows.filter((r) => r.cod_conta === code && (r.rotulo ?? "Padrão") === "Padrão");
  if (mine.length === 0) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    conta: mine[0]!.conta,
    bruta: num(mine.find((r) => r.coluna === DCA_GROSS)?.valor),
    deducoes: mine
      .filter((r) => r.coluna !== DCA_GROSS && num(r.valor) !== null)
      .map((r) => ({ coluna: r.coluna, valor: r.valor as number })),
  };
}

/** População informada pelo SICONFI na DCA (primeiro valor válido). */
export function dcaPopulation(rows: DcaRowInput[]): number | null {
  const n = rows.map((r) => Number(r.populacao)).find((x) => Number.isFinite(x) && x > 0);
  return n ?? null;
}
