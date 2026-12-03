import { OFFICE_LABEL, formatBRL } from "@g360/shared";
import { SourceLink } from "@/components/legislative";

export interface ElectionView {
  year: number;
  office: keyof typeof OFFICE_LABEL;
  turn: number;
  candidateNumber: string | null;
  partyAcronym: string | null;
  result: string;
  votes: number | null;
  declaredAssetsTotal: { toString(): string } | null;
  declaredAssetsCount: number | null;
  sourceUrl: string;
  votesSourceUrl: string | null;
  assetsSourceUrl: string | null;
}

const votesText = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "voto" : "votos"}`;

/** Linha curta para listas: "12.345 votos em 2024". Vazia se o TSE não trouxe os votos. */
export function ElectionVotesLine({ election }: { election: ElectionView | null }) {
  if (!election || election.votes === null) return null;
  return (
    <span className="tabular-nums">
      {votesText(election.votes)} em {election.year}
      {election.turn > 1 ? ` (${election.turn}º turno)` : ""}
    </span>
  );
}

/**
 * Resultado oficial da eleição, sem comentário: só o que a Justiça Eleitoral publicou,
 * com a fonte de cada número.
 */
export function ElectionFacts({ election }: { election: ElectionView }) {
  const facts: { label: string; value: string; source?: string | null }[] = [
    { label: "Cargo disputado", value: OFFICE_LABEL[election.office] },
    { label: "Situação", value: election.result },
  ];
  if (election.votes !== null) {
    facts.push({
      label: election.turn > 1 ? `Votos no ${election.turn}º turno` : "Votos no município",
      value: election.votes.toLocaleString("pt-BR"),
      source: election.votesSourceUrl,
    });
  }
  if (election.candidateNumber) {
    facts.push({ label: "Número na urna", value: election.candidateNumber });
  }
  if (election.partyAcronym) {
    facts.push({ label: "Partido na eleição", value: election.partyAcronym });
  }
  if (election.declaredAssetsTotal !== null && election.declaredAssetsCount !== null) {
    const n = election.declaredAssetsCount;
    facts.push({
      label: "Bens declarados ao TSE",
      value: `${formatBRL(Number(election.declaredAssetsTotal.toString()))} em ${n} ${n === 1 ? "bem" : "bens"}`,
      source: election.assetsSourceUrl,
    });
  }
  return (
    <div className="space-y-3">
      <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.label}>
            <dt className="text-muted-foreground">{f.label}</dt>
            <dd className="font-medium tabular-nums">
              {f.value}
              {f.source && (
                <>
                  {" · "}
                  <SourceLink href={f.source} label="fonte" />
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        Dados da Justiça Eleitoral, reproduzidos como foram publicados.{" "}
        <SourceLink href={election.sourceUrl} label="Conjunto de dados do TSE" />
      </p>
    </div>
  );
}
