/**
 * Cálculos da página de uma matéria da Câmara: placar da votação, próximo passo e linha do tempo.
 * Tudo sai dos campos coletados da fonte oficial; nada aqui estima, prevê ou preenche lacunas.
 */
import { billFamily } from "./bill-impact";
import type { VoteChoice } from "./domain";
import type { BillStage } from "./legislative";

/** Ordem de exibição do placar. Ausente (registrado) e "informação indisponível" ficam separados. */
export const VOTE_ORDER: VoteChoice[] = [
  "YES",
  "NO",
  "ABSTENTION",
  "ABSENT",
  "IMPEDED",
  "UNAVAILABLE",
];

export interface VoteTally {
  counts: Record<VoteChoice, number>;
  total: number;
  /** Percentual de cada opção sobre o total de registros (inteiro, arredondado; pode não somar 100). */
  pct: Record<VoteChoice, number>;
}

export function tallyVotes(choices: VoteChoice[]): VoteTally {
  const counts = Object.fromEntries(VOTE_ORDER.map((k) => [k, 0])) as Record<VoteChoice, number>;
  for (const c of choices) counts[c] += 1;
  const total = choices.length;
  const pct = Object.fromEntries(
    VOTE_ORDER.map((k) => [k, total ? Math.round((counts[k] / total) * 100) : 0]),
  ) as Record<VoteChoice, number>;
  return { counts, total, pct };
}

/** Próximo passo pela etapa. null quando não há etapa seguinte a explicar. */
export function billNextStep(kind: string, stage: BillStage): string | null {
  const f = billFamily(kind);
  if (stage === "WITHDRAWN" || stage === "ARCHIVED") return "Nenhum. A matéria saiu de tramitação.";
  if (stage === "REJECTED") return "Nenhum. A matéria foi rejeitada pela Câmara.";
  if (f === "law") {
    switch (stage) {
      case "FILED":
        return "Passar pelas comissões da Câmara, que dão parecer, e depois ir a votação no plenário.";
      case "IN_COMMITTEE":
        return "Receber o parecer das comissões e entrar na pauta de votação do plenário.";
      case "READY_FOR_VOTE":
        return "Ser votado pelos vereadores no plenário.";
      case "APPROVED":
        return "Seguir para as etapas finais (como sanção ou promulgação) e ser publicado como lei.";
      case "VETOED":
      case "PARTIALLY_VETOED":
        return "A Câmara decide se mantém ou derruba o veto.";
      case "SANCTIONED":
        return "Ser publicado como lei, se ainda não foi.";
      case "PUBLISHED":
        return "Nenhum. Já é lei.";
    }
  }
  if (f === "amendment")
    return stage === "APPROVED"
      ? "Passa a fazer parte do projeto, que segue sua própria tramitação."
      : "Ser votada junto com o projeto a que pertence.";
  if (f === "request" || f === "information" || f === "suggestion")
    return stage === "APPROVED"
      ? "O pedido é enviado a quem foi dirigido. Não há votação de lei."
      : null;
  return null;
}

export type TimelineKind = "filed" | "document" | "vote" | "law";

export interface TimelineStep {
  kind: TimelineKind;
  date: Date;
  title: string;
  detail?: string;
  href?: string;
}

/**
 * Linha do tempo só com etapas que têm data registrada: protocolo, documentos (parecer, emenda…),
 * votações e publicação da lei. Etapa sem data oficial não aparece.
 */
export function buildTimeline(input: {
  filedAt?: Date | null;
  sourceUrl: string;
  documents: { kind: string; title: string; url: string; date: Date | null }[];
  votes: { votedAt: Date; roundLabel: string; result: string | null; sourceUrl: string }[];
  law?: {
    kind: string;
    number: number;
    year: number;
    sanctionedAt?: Date | null;
    publishedAt?: Date | null;
    officialUrl: string;
  } | null;
}): TimelineStep[] {
  const steps: TimelineStep[] = [];
  if (input.filedAt)
    steps.push({ kind: "filed", date: input.filedAt, title: "Protocolado", href: input.sourceUrl });
  for (const d of input.documents) {
    if (!d.date) continue;
    steps.push({
      kind: "document",
      date: d.date,
      title: d.kind ? d.kind.charAt(0).toUpperCase() + d.kind.slice(1) : "Documento",
      detail: d.title,
      href: d.url,
    });
  }
  const seen = new Set<string>();
  for (const v of input.votes) {
    const key = `${v.votedAt.toISOString()}|${v.roundLabel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    steps.push({
      kind: "vote",
      date: v.votedAt,
      title: `Votado em plenário${v.roundLabel ? ` (${v.roundLabel})` : ""}`,
      detail: v.result ? `Resultado: ${v.result}` : undefined,
      href: v.sourceUrl,
    });
  }
  const law = input.law;
  if (law?.sanctionedAt)
    steps.push({
      kind: "law",
      date: law.sanctionedAt,
      title: "Sancionado",
      detail: `${law.kind} ${law.number}/${law.year}`,
      href: law.officialUrl,
    });
  if (law?.publishedAt)
    steps.push({
      kind: "law",
      date: law.publishedAt,
      title: "Publicado como lei",
      detail: `${law.kind} ${law.number}/${law.year}`,
      href: law.officialUrl,
    });
  return steps.sort((a, b) => a.date.getTime() - b.date.getTime());
}
