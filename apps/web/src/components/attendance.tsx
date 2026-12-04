import Link from "next/link";
import { formatDay, formatPercent } from "@g360/shared";
import { SourceLink } from "@/components/legislative";
import type { AttendanceSummary } from "@/lib/legislative";

/** Período das sessões já importadas. As sessões entram aos poucos: o número não cobre o mandato inteiro. */
export function AttendancePeriod({ summary }: { summary: AttendanceSummary }) {
  if (!summary.from || !summary.to) return null;
  const one = summary.from.getTime() === summary.to.getTime();
  return (
    <p className="text-sm text-muted-foreground">
      {one
        ? `Período coberto: sessão de ${formatDay(summary.from)}.`
        : `Período coberto: de ${formatDay(summary.from)} a ${formatDay(summary.to)}.`}{" "}
      Conta só as sessões cuja lista de presença já foi importada da Câmara Municipal, não o mandato
      inteiro.
    </p>
  );
}

export const attendanceRate = (s: AttendanceSummary) =>
  s.sessions ? formatPercent(s.present / s.sessions) : "Sem registro";

export interface AttendanceRow {
  present: boolean;
  justification: string | null;
  session: { id: string; kind: string; number: string | null; date: Date; sourceUrl: string };
}

function statusLabel(r: AttendanceRow) {
  if (r.present) return "Presente";
  return r.justification ? r.justification : "Ausente, sem justificativa registrada";
}

const VISIBLE = 12;

function Rows({ rows }: { rows: AttendanceRow[] }) {
  return (
    <ul className="record-plain">
      {rows.map((r) => (
        <li
          key={r.session.id}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4 sm:px-7"
        >
          <span>
            <span className="font-medium">{formatDay(r.session.date)}</span>
            <span className="text-muted-foreground">
              {" · "}Sessão {r.session.kind.toLocaleLowerCase("pt-BR")}
              {r.session.number ? ` nº ${r.session.number}` : ""}
            </span>
          </span>
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className={r.present ? "" : "font-medium"}>{statusLabel(r)}</span>
            <SourceLink href={r.session.sourceUrl} label="Registro da sessão" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Comparecimento no perfil: taxa em destaque, barra por situação, período coberto e a lista por sessão. */
export function AttendanceSection({
  summary,
  rows,
}: {
  summary: AttendanceSummary;
  rows: AttendanceRow[];
}) {
  const parts = [
    { key: "present", label: "Presenças", n: summary.present, cls: "bg-success" },
    {
      key: "justified",
      label: "Ausências justificadas",
      n: summary.justified,
      cls: "bg-[#d4a106] dark:bg-warning",
    },
    {
      key: "unjustified",
      label: "Ausências sem justificativa registrada",
      n: summary.unjustified,
      cls: "bg-danger",
    },
  ];
  return (
    <section aria-labelledby="comparecimento-title" id="comparecimento" className="scroll-mt-24">
      <div data-reveal>
        <p className="pill">Presença</p>
        <h2 id="comparecimento-title" className="display-2 mt-4">
          Comparecimento às sessões
        </h2>
        <p className="mt-3 max-w-xl text-pretty text-lg text-muted-foreground">
          Presença nas sessões da Câmara, a partir das listas oficiais.
        </p>
      </div>
      {summary.sessions === 0 ? (
        <p className="mt-6 text-muted-foreground">
          Ainda não há lista de presença importada para este representante.
        </p>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-1 gap-8 border-y border-border py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center">
            <div>
              <p className="text-sm text-muted-foreground">Comparecimento</p>
              <p className="mt-1 text-[4rem] font-semibold leading-none tabular-nums tracking-[-0.06em] sm:text-[5.5rem]">
                {attendanceRate(summary)}
              </p>
              <p className="mt-3 text-[0.9375rem] text-muted-foreground">
                <span className="font-medium text-foreground">
                  {summary.present} de {summary.sessions}
                </span>{" "}
                sessões com presença
              </p>
            </div>
            <div>
              <div
                className="flex h-3 gap-[3px] overflow-hidden rounded-full bg-foreground/[0.06]"
                role="img"
                aria-label={parts.map((p) => `${p.label}: ${p.n}`).join(", ")}
              >
                {parts
                  .filter((p) => p.n > 0)
                  .map((p) => (
                    <span
                      key={p.key}
                      data-grow
                      className={`h-full ${p.cls}`}
                      style={{ width: `${(p.n / summary.sessions) * 100}%` }}
                    />
                  ))}
              </div>
              <dl className="mt-5 grid grid-cols-1 gap-x-6 sm:grid-cols-3">
                {parts.map((p) => (
                  <div key={p.key} className="border-t border-border py-4">
                    <dt className="flex items-start gap-1.5 text-[0.8125rem] leading-snug text-muted-foreground">
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${p.cls}`}
                        aria-hidden="true"
                      />
                      {p.label}
                    </dt>
                    <dd className="mt-1.5 text-3xl font-semibold tabular-nums tracking-[-0.04em]">
                      {p.n}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <div className="mt-4">
            <AttendancePeriod summary={summary} />
          </div>
          <div className="mt-6">
            <Rows rows={rows.slice(0, VISIBLE)} />
          </div>
          {rows.length > VISIBLE && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-accent-strong">
                Ver as outras {rows.length - VISIBLE} sessões
              </summary>
              <div className="mt-3">
                <Rows rows={rows.slice(VISIBLE)} />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

/** Comparativo da página de vereadores, em ordem alfabética (sem ranking). */
export function AttendanceTable({
  people,
}: {
  people: {
    id: string;
    slug: string;
    ballotName: string;
    summary: AttendanceSummary | undefined;
  }[];
}) {
  const withData = people.filter((p) => p.summary && p.summary.sessions > 0);
  if (withData.length === 0) return null;
  const overall: AttendanceSummary = {
    sessions: Math.max(...withData.map((p) => p.summary!.sessions)),
    present: 0,
    justified: 0,
    unjustified: 0,
    from: new Date(Math.min(...withData.map((p) => p.summary!.from!.getTime()))),
    to: new Date(Math.max(...withData.map((p) => p.summary!.to!.getTime()))),
  };
  return (
    <section aria-labelledby="presenca-title" id="presenca" className="scroll-mt-20 space-y-3">
      <h2 id="presenca-title" className="section-title">
        Comparecimento às sessões
      </h2>
      <AttendancePeriod summary={overall} />
      <div className="data-plain">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">
            Presença dos vereadores em exercício nas sessões importadas, em ordem alfabética
          </caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-4 font-medium">
                Vereador
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Comparecimento
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Presenças
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">
                Ausências justificadas
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Sem justificativa registrada
              </th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-b border-border/60">
                <th scope="row" className="py-2.5 pr-4 font-medium">
                  <Link
                    href={`/representantes/${p.slug}#comparecimento`}
                    className="hover:underline"
                  >
                    {p.ballotName}
                  </Link>
                </th>
                {p.summary && p.summary.sessions > 0 ? (
                  <>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {attendanceRate(p.summary)}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {p.summary.present} de {p.summary.sessions}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{p.summary.justified}</td>
                    <td className="py-2.5 text-right tabular-nums">{p.summary.unjustified}</td>
                  </>
                ) : (
                  <td colSpan={4} className="py-2.5 text-right text-muted-foreground">
                    Sem registro de presença importado
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        A lista está em ordem alfabética. Ausência justificada é a registrada assim pela Câmara; o
        portal não avalia o motivo.
      </p>
    </section>
  );
}
