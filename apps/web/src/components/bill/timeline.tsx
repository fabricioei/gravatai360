import { ExternalLink } from "lucide-react";
import { formatDay, type TimelineStep } from "@g360/shared";

const DOT: Record<TimelineStep["kind"], string> = {
  filed: "bg-foreground",
  document: "bg-muted-foreground",
  vote: "bg-accent-strong",
  law: "bg-success",
};

/** Tramitação: só etapas com data registrada na fonte oficial, da mais antiga à mais recente. */
export function BillTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <section
      aria-labelledby="tramitacao"
      className="rounded-3xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id="tramitacao" className="text-xl font-semibold tracking-[-0.03em]">
        Tramitação
      </h2>
      {steps.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          A fonte oficial ainda não traz etapas com data.
        </p>
      ) : (
        <ol className="mt-4">
          {steps.map((s, i) => (
            <li key={`${s.kind}-${i}`} className="relative flex gap-3 pb-5 last:pb-0">
              {i < steps.length - 1 && (
                <span
                  className="absolute left-[5px] top-4 h-full w-px bg-border"
                  aria-hidden="true"
                />
              )}
              <span
                className={`relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-surface ${DOT[s.kind]}`}
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs tabular-nums text-muted-foreground">
                  <time dateTime={s.date.toISOString().slice(0, 10)}>{formatDay(s.date)}</time>
                </p>
                <p className="text-sm font-medium">
                  {s.href ? (
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      {s.title}
                      <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                      <span className="sr-only"> (fonte oficial, abre em nova aba)</span>
                    </a>
                  ) : (
                    s.title
                  )}
                </p>
                {s.detail && <p className="text-sm text-muted-foreground">{s.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
