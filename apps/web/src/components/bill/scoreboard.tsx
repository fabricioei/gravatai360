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
  if (/aprovad/i.test(result)) return "border-success/30 bg-surface text-success";
  if (/rejeitad/i.test(result)) return "border-danger/30 bg-surface text-danger";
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

/** Mesmas cores do placar, para o traço do medidor (SVG). */
const VOTE_STROKE: Record<VoteChoice, string> = {
  YES: "stroke-success",
  NO: "stroke-danger",
  ABSTENTION: "stroke-[#d4a106] dark:stroke-warning",
  ABSENT: "stroke-foreground/55",
  IMPEDED: "stroke-foreground/30",
  UNAVAILABLE: "stroke-muted-foreground/40",
};

/** Medidor em semicírculo: cada trecho é uma opção de voto, na ordem do placar. */
function Gauge({ choices, label }: { choices: VoteChoice[]; label: string }) {
  const t = tallyVotes(choices);
  const R = 150;
  const cx = 180;
  const cy = 170;
  const gap = t.total > 1 ? 0.035 : 0;
  const keys = VOTE_ORDER.filter((k) => t.counts[k]);
  const before = (i: number) => keys.slice(0, i).reduce((acc, k) => acc + t.counts[k], 0);
  const p = (a: number) =>
    `${(cx + R * Math.cos(a)).toFixed(1)} ${(cy - R * Math.sin(a)).toFixed(1)}`;
  const parts = keys.map((k, i) => {
    const start = Math.PI - (Math.PI * before(i)) / t.total;
    const sweep = (Math.PI * t.counts[k]) / t.total;
    const a0 = start - (i === 0 ? 0 : gap / 2);
    const a1 = start - sweep + (i === keys.length - 1 ? 0 : gap / 2);
    return { k, d: `M${p(a0)} A${R} ${R} 0 0 1 ${p(a1)}`, i };
  });
  return (
    <svg
      viewBox="0 0 360 190"
      className="mx-auto w-full max-w-[22rem]"
      role="img"
      aria-label={`${label}: ${VOTE_ORDER.filter((k) => t.counts[k])
        .map((k) => `${VOTE_CHOICE[k]} ${t.counts[k]}`)
        .join(", ")}`}
    >
      <path
        d={`M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}`}
        fill="none"
        className="stroke-foreground/[0.06]"
        strokeWidth="28"
        strokeLinecap="round"
      />
      {parts.map(({ k, d, i }) => (
        <path
          key={k}
          d={d}
          fill="none"
          className={VOTE_STROKE[k]}
          strokeWidth="28"
          strokeLinecap={parts.length === 1 ? "round" : "butt"}
          data-draw={i * 0.12}
        />
      ))}
    </svg>
  );
}

/** Placar oficial: a votação mais recente em destaque; as anteriores, recolhidas abaixo. */
export function VoteScoreboard({ rounds }: { rounds: VoteRound[] }) {
  if (rounds.length === 0)
    return (
      <section
        aria-labelledby="placar"
        className="rounded-[1.75rem] bg-muted px-5 py-7 sm:rounded-[2rem] sm:px-10"
      >
        <h2 id="placar" className="text-sm font-medium text-muted-foreground">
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

  const headline = latest!.result
    ? /aprovad/i.test(latest!.result) || /rejeitad/i.test(latest!.result)
      ? `${latest!.result} por ${t.counts.YES} ${t.counts.YES === 1 ? "voto" : "votos"} a ${t.counts.NO}.`
      : `${latest!.result}.`
    : `${t.counts.YES} a favor, ${t.counts.NO} contra.`;

  return (
    <section
      id="placar-oficial"
      aria-labelledby="placar"
      className="scroll-mt-20 rounded-[1.75rem] bg-muted px-5 py-7 sm:rounded-[2rem] sm:px-10 sm:py-10"
    >
      <div className="grid items-center gap-6 sm:grid-cols-[1fr_auto] sm:gap-10">
        <div data-reveal className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 id="placar" className="text-sm font-medium text-muted-foreground">
              Placar oficial
            </h2>
            {latest!.result && (
              <p
                className={`rounded-full border px-2.5 py-0.5 text-[0.8125rem] font-semibold ${resultTone(latest!.result)}`}
              >
                Resultado: {latest!.result}
              </p>
            )}
          </div>
          <p className="mt-3 text-balance text-[2rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[2.75rem]">
            {headline}
          </p>
          <p className="mt-3 text-[0.9375rem] text-muted-foreground">{when.join(" · ")}</p>
        </div>
        <div className="mx-auto w-full max-w-[15rem] text-center sm:w-[15rem]">
          <Gauge choices={latest!.choices} label="Distribuição dos votos" />
          <p
            className="-mt-12 text-[3.5rem] font-semibold leading-none tabular-nums tracking-[-0.06em]"
            aria-hidden="true"
            data-count={t.counts.YES}
          >
            {t.counts.YES}
          </p>
          <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
            de {t.total} {t.total === 1 ? "voto registrado" : "votos registrados"} a favor
          </p>
        </div>
      </div>

      <dl
        data-stagger
        className="mt-8 grid grid-cols-2 gap-y-5 border-t border-foreground/10 pt-6 sm:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] sm:divide-x sm:divide-foreground/10"
      >
        {shown.map((k) => (
          <div key={k} className="min-w-0 sm:px-5 sm:first:pl-0">
            <dt className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
              <span
                className={`size-2 shrink-0 rounded-full ${VOTE_COLOR[k]}`}
                aria-hidden="true"
              />
              {PLURAL[k]}
            </dt>
            <dd className="mt-1.5 flex items-baseline gap-1.5">
              <span
                className="text-[2rem] font-semibold tabular-nums leading-none tracking-[-0.04em]"
                data-count={t.counts[k]}
              >
                {t.counts[k]}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">{t.pct[k]}%</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          Percentuais sobre o total de registros.
          {t.counts.ABSENT > 0 && t.counts.UNAVAILABLE > 0
            ? " Ausente é falta registrada pela Câmara; sem informação é voto não publicado."
            : t.counts.UNAVAILABLE > 0
              ? " Sem informação: a Câmara não publicou esse voto."
              : ""}
        </p>
        <SourceLink href={latest!.sourceUrl} label="Registro oficial da votação" />
      </div>

      {older.length > 0 && (
        <details className="group mt-5 border-t border-foreground/10 pt-4">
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
