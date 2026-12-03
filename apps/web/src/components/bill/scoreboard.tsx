import { VOTE_CHOICE, VOTE_ORDER, formatDate, tallyVotes, type VoteChoice } from "@g360/shared";
import { SourceLink } from "@/components/legislative";

/** Cores do placar. Ausente (falta registrada) e sem informação (voto não publicado) nunca se confundem. */
export const VOTE_COLOR: Record<VoteChoice, string> = {
  YES: "bg-success",
  NO: "bg-danger",
  ABSTENTION: "bg-[#d4a106] dark:bg-warning",
  ABSENT: "bg-foreground/55",
  IMPEDED: "bg-foreground/30",
  UNAVAILABLE:
    "bg-[repeating-linear-gradient(135deg,var(--border)_0_4px,var(--muted-foreground)_4px_6px)]",
};

const PLURAL: Record<VoteChoice, string> = {
  YES: "Favoráveis",
  NO: "Contrários",
  ABSTENTION: "Abstenções",
  ABSENT: "Ausentes",
  IMPEDED: "Impedidos",
  UNAVAILABLE: "Sem informação",
};

export interface VoteRound {
  key: string;
  votedAt: Date;
  roundLabel: string;
  sessionLabel: string | null;
  result: string | null;
  sourceUrl: string;
  choices: VoteChoice[];
}

function resultTone(result: string | null) {
  if (!result) return "border-border text-muted-foreground";
  if (/aprovad/i.test(result)) return "border-success/30 bg-success/10 text-success";
  if (/rejeitad/i.test(result)) return "border-danger/30 bg-danger/10 text-danger";
  return "border-border text-foreground";
}

function Bar({ choices, label }: { choices: VoteChoice[]; label: string }) {
  const t = tallyVotes(choices);
  return (
    <div
      role="img"
      aria-label={`${label}: ${VOTE_ORDER.filter((k) => t.counts[k])
        .map((k) => `${VOTE_CHOICE[k]} ${t.counts[k]}`)
        .join(", ")}`}
      className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
    >
      {VOTE_ORDER.filter((k) => t.counts[k]).map((k) => (
        <span
          key={k}
          className={`grow-x h-full origin-left ${VOTE_COLOR[k]}`}
          style={{ width: `${(t.counts[k] / t.total) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** Placar oficial: a votação mais recente em destaque; as anteriores, recolhidas abaixo. */
export function VoteScoreboard({ rounds }: { rounds: VoteRound[] }) {
  if (rounds.length === 0)
    return (
      <section
        aria-labelledby="placar"
        className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
      >
        <h2 id="placar" className="label-mono text-muted-foreground">
          Placar oficial
        </h2>
        <p className="mt-3 text-muted-foreground">Ainda não há votação nominal publicada.</p>
      </section>
    );
  const [latest, ...older] = [...rounds].sort((a, b) => b.votedAt.getTime() - a.votedAt.getTime());
  const t = tallyVotes(latest!.choices);
  const shown = VOTE_ORDER.filter(
    (k) => k === "YES" || k === "NO" || k === "ABSTENTION" || t.counts[k] > 0,
  );
  const when = [
    formatDate(latest!.votedAt),
    latest!.roundLabel || null,
    latest!.sessionLabel,
  ].filter(Boolean);

  return (
    <section
      id="placar-oficial"
      aria-labelledby="placar"
      className="scroll-mt-20 space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="placar" className="label-mono text-muted-foreground">
            Placar oficial
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{when.join(" · ")}</p>
        </div>
        {latest!.result && (
          <p
            className={`rounded-full border px-3 py-1 text-sm font-semibold ${resultTone(latest!.result)}`}
          >
            Resultado: {latest!.result}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 min-[420px]:grid-cols-4 sm:grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]">
        {shown.map((k) => (
          <div key={k} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
              <span
                className={`size-2.5 shrink-0 rounded-full ${VOTE_COLOR[k]}`}
                aria-hidden="true"
              />
              {PLURAL[k]}
            </dt>
            <dd className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
                {t.counts[k]}
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">{t.pct[k]}%</span>
            </dd>
          </div>
        ))}
      </dl>

      <Bar choices={latest!.choices} label="Distribuição dos votos" />

      <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          {t.total} {t.total === 1 ? "voto registrado" : "votos registrados"}. Percentuais sobre o
          total de registros.
          {t.counts.ABSENT > 0 && t.counts.UNAVAILABLE > 0
            ? " Ausente é falta registrada pela Câmara; sem informação é voto não publicado."
            : t.counts.UNAVAILABLE > 0
              ? " Sem informação: a Câmara não publicou esse voto."
              : ""}
        </p>
        <SourceLink href={latest!.sourceUrl} label="Registro oficial da votação" />
      </div>

      {older.length > 0 && (
        <details className="group border-t border-border pt-4">
          <summary className="cursor-pointer text-sm font-medium">
            {older.length === 1 ? "Votação anterior" : `${older.length} votações anteriores`}
          </summary>
          <ul className="mt-3 space-y-4">
            {older.map((r) => {
              const o = tallyVotes(r.choices);
              return (
                <li key={r.key} className="space-y-2">
                  <p className="text-sm">
                    {[formatDate(r.votedAt), r.roundLabel || null, r.sessionLabel]
                      .filter(Boolean)
                      .join(" · ")}
                    {r.result ? ` · Resultado: ${r.result}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {VOTE_ORDER.filter((k) => o.counts[k])
                      .map((k) => `${VOTE_CHOICE[k]}: ${o.counts[k]}`)
                      .join(" · ")}
                  </p>
                  <Bar choices={r.choices} label="Distribuição dos votos" />
                  <SourceLink href={r.sourceUrl} label="Registro oficial da votação" />
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
