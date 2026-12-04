/**
 * Rótulos e indicadores de atenção de licitações e contratos.
 *
 * Indicadores de atenção seguem critérios públicos e objetivos, explicados ao cidadão.
 * NÃO constituem prova nem indício de irregularidade: servem para orientar a leitura.
 */
export const MODALITY_LABEL: Record<string, string> = {
  PREGAO: "Pregão",
  CONCORRENCIA: "Concorrência",
  CONCURSO: "Concurso",
  LEILAO: "Leilão",
  DIALOGO_COMPETITIVO: "Diálogo competitivo",
  DISPENSA: "Dispensa de licitação",
  INEXIGIBILIDADE: "Inexigibilidade",
  CREDENCIAMENTO: "Credenciamento",
  ATA_REGISTRO_PRECOS: "Ata de registro de preços",
  OTHER: "Outra modalidade",
};

export interface AttentionFlag {
  key: string;
  label: string;
  /** Critério objetivo, exibido junto do indicador. */
  criterion: string;
}

export const ATTENTION_DISCLAIMER =
  "Indicadores de atenção seguem critérios públicos e objetivos. Não são prova nem indício de irregularidade: muitas situações têm justificativa legal. Consulte sempre o processo na fonte oficial.";

export function procurementFlags(p: {
  modality: string;
  estimatedValue?: number | null;
  awardedValue?: number | null;
}): AttentionFlag[] {
  const flags: AttentionFlag[] = [];
  if (p.modality === "DISPENSA" || p.modality === "INEXIGIBILIDADE") {
    flags.push({
      key: "direct",
      label: "Contratação direta",
      criterion:
        "Modalidade informada na fonte é dispensa ou inexigibilidade (Lei 14.133/2021, arts. 72 a 75): não houve disputa entre fornecedores.",
    });
  }
  if (
    p.estimatedValue !== null &&
    p.estimatedValue !== undefined &&
    p.awardedValue !== null &&
    p.awardedValue !== undefined &&
    p.estimatedValue > 0 &&
    p.awardedValue > p.estimatedValue
  ) {
    flags.push({
      key: "above-estimate",
      label: "Homologado acima do estimado",
      criterion:
        "Valor total homologado maior que o valor total estimado, ambos informados na fonte.",
    });
  }
  return flags;
}

export function contractFlags(c: {
  initialValue?: number | null;
  globalValue?: number | null;
  endsAt?: Date | null;
  now?: Date;
}): AttentionFlag[] {
  const flags: AttentionFlag[] = [];
  if (
    c.initialValue !== null &&
    c.initialValue !== undefined &&
    c.globalValue !== null &&
    c.globalValue !== undefined &&
    c.initialValue > 0 &&
    c.globalValue > c.initialValue * 1.25
  ) {
    flags.push({
      key: "over-25",
      label: "Valor global mais de 25% acima do inicial",
      criterion:
        "Valor global informado na fonte supera em mais de 25% o valor inicial. A Lei 14.133/2021 (art. 125) fixa 25% como limite geral de acréscimos, com exceções (ex.: reforma de edifício, até 50%).",
    });
  }
  if (c.endsAt && c.endsAt.getTime() < (c.now ?? new Date()).getTime()) {
    flags.push({
      key: "ended",
      label: "Vigência encerrada",
      criterion:
        "Data de fim de vigência informada na fonte já passou. Pode haver prorrogação ainda não publicada.",
    });
  }
  return flags;
}

/** Página pública da contratação no PNCP (formato conferido em pncp.gov.br/app/editais em 04/12/2026). */
export function pncpEditalUrl(raw: unknown): string | null {
  const r = (raw ?? {}) as {
    orgaoEntidade?: { cnpj?: string | null } | null;
    anoCompra?: number | string | null;
    sequencialCompra?: number | string | null;
  };
  const cnpj = String(r.orgaoEntidade?.cnpj ?? "").replace(/\D/g, "");
  const ano = String(r.anoCompra ?? "");
  const seq = String(r.sequencialCompra ?? "");
  if (cnpj.length !== 14 || !/^\d{4}$/.test(ano) || !/^\d+$/.test(seq)) return null;
  return `https://pncp.gov.br/app/editais/${cnpj}/${ano}/${seq}`;
}
