import Link from "next/link";
import { CAMARA_PRESIDENCY, formatDay } from "@g360/shared";
import { RepresentativeAvatar, SourceLink } from "@/components/legislative";
import { PageSection } from "@/components/page-layout";
import type { ActivityRankingData } from "@/lib/legislative";

type Row = ActivityRankingData["rows"][number];

export const ACTIVITY_ORDERS = [
  { value: "", label: "Índice" },
  { value: "presenca", label: "Presença" },
  { value: "votacoes", label: "Votações" },
  { value: "proposicoes", label: "Proposições" },
] as const;
export type ActivityOrder = (typeof ACTIVITY_ORDERS)[number]["value"];

export const parseActivityOrder = (v?: string): ActivityOrder =>
  ACTIVITY_ORDERS.some((o) => o.value === v) ? (v as ActivityOrder) : "";

/** Valor usado para ordenar por um critério; quem não tem o critério (n/a) vai para o fim. */
function metric(r: Row, order: ActivityOrder): number {
  if (order === "presenca") return r.presence.rate ?? -1;
  if (order === "votacoes") return r.voting.rate ?? -1;
  if (order === "proposicoes") return r.proposals.perSession;
  return r.score;
}

function ordered(rows: Row[], order: ActivityOrder) {
  if (!order) return rows.map((r) => ({ row: r, pos: r.rank }));
  const sorted = [...rows].sort(
    (a, b) =>
      metric(b, order) - metric(a, order) ||
      b.score - a.score ||
      a.rep.ballotName.localeCompare(b.rep.ballotName, "pt-BR"),
  );
  const out: { row: Row; pos: number }[] = [];
  sorted.forEach((row, i) => {
    const prev = out[i - 1];
    out.push({
      row,
      pos: prev && metric(prev.row, order) === metric(row, order) ? prev.pos : i + 1,
    });
  });
  return out;
}

/** Percentual inteiro, sempre arredondado para baixo: 99,8% aparece como 99%, nunca como 100%. */
const pct = (rate: number | null) =>
  rate === null ? "—" : `${Math.floor(rate * 100 + 1e-9).toLocaleString("pt-BR")}%`;

/** Barra fina 0–100%. Puramente visual: o número fica ao lado, em texto. */
function Meter({ value, strong }: { value: number | null; strong?: boolean }) {
  return (
    <span aria-hidden="true" className="block h-1 w-full overflow-hidden rounded-full bg-muted">
      {value !== null && value > 0 && (
        <span
          data-grow
          className={`block h-full rounded-full ${strong ? "bg-foreground" : "bg-accent"}`}
          style={{ width: `${Math.max(2, Math.round(value * 100))}%` }}
        />
      )}
    </span>
  );
}

function partyOf(r: Row) {
  return r.rep.term.party?.acronym ?? null;
}

function proposalsLabel(n: number) {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? "proposição" : "proposições"}`;
}

function Highlight({ row, tiedWith }: { row: Row; tiedWith: Row[] }) {
  const party = partyOf(row);
  const profile = `/representantes/${row.rep.slug}`;
  const facts = [
    {
      label: "Presença nas sessões",
      short: "Presença",
      value: pct(row.presence.rate),
      detail:
        row.presence.total > 0
          ? `${row.presence.done} de ${row.presence.total} sessões com lista`
          : "Sem lista de presença no período",
      href: `${profile}#comparecimento`,
      rate: row.presence.rate,
    },
    {
      label: "Participação nas votações",
      short: "Votações",
      value: row.voting.exemptNote ? "Não se aplica" : pct(row.voting.rate),
      detail:
        row.voting.exemptNote ?? `${row.voting.done} de ${row.voting.total} votações nominais`,
      href: `${profile}#votos`,
      rate: row.voting.rate,
    },
    {
      label: "Proposições apresentadas",
      short: "Proposições",
      value: row.proposals.count.toLocaleString("pt-BR"),
      detail: `${row.proposals.perSession.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por sessão em exercício`,
      href: `${profile}#autoria`,
      rate: row.proposals.relative,
    },
  ];
  return (
    <div data-reveal className="overflow-hidden rounded-[1.75rem] bg-accent-soft p-6 sm:p-10">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="flex min-w-0 flex-row items-center gap-5 sm:gap-7">
          <RepresentativeAvatar name={row.rep.ballotName} photoUrl={row.rep.photoUrl} size="xl" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-accent-strong">
              {tiedWith.length ? "Mais ativos no período, empatados" : "Mais ativo no período"}
            </p>
            <p className="display-2 mt-2 text-balance">
              <Link href={profile} className="hover:underline">
                {row.rep.ballotName}
              </Link>
            </p>
            <p className="mt-2 text-muted-foreground">
              {[party, row.rep.term.note].filter(Boolean).join(" · ") || "Vereador(a)"}
              {tiedWith.length > 0 && (
                <>
                  {" · empatado com "}
                  {tiedWith.map((t, i) => (
                    <span key={t.id}>
                      {i > 0 ? (i === tiedWith.length - 1 ? " e " : ", ") : ""}
                      <Link href={`/representantes/${t.rep.slug}`} className="underline">
                        {t.rep.ballotName}
                      </Link>
                    </span>
                  ))}
                </>
              )}
            </p>
          </div>
        </div>
        <div className="lg:text-right">
          <p className="figure text-6xl text-foreground sm:text-7xl">
            <span data-count={row.score}>{row.score}</span>
            <span className="text-2xl text-muted-foreground sm:text-3xl">/100</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">índice de atividade</p>
        </div>
      </div>
      <dl className="mt-8 grid grid-cols-3 gap-x-4 border-t border-foreground/10 sm:gap-x-8">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0 pt-5">
            <dt className="text-sm text-muted-foreground">
              <span className="sm:hidden">{f.short}</span>
              <span className="hidden sm:inline">{f.label}</span>
            </dt>
            <dd className="mt-2">
              <Link href={f.href} className="stat-value block hover:underline">
                {f.value}
              </Link>
              <span className="mt-3 block">
                <Meter value={f.rate} strong />
              </span>
              <span className="mt-2 block text-xs text-muted-foreground sm:text-sm">
                {f.detail}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RankRow({ row, pos }: { row: Row; pos: number }) {
  const party = partyOf(row);
  const voting = row.voting.rate;
  return (
    <li>
      <Link
        href={`/representantes/${row.rep.slug}`}
        className="grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 py-4 hover:bg-muted/60 sm:grid-cols-[2.5rem_auto_minmax(0,1.3fr)_repeat(3,minmax(0,1fr))_4rem] sm:gap-x-5"
      >
        <span className="figure text-lg text-muted-foreground tabular-nums">{pos}º</span>
        <RepresentativeAvatar name={row.rep.ballotName} photoUrl={row.rep.photoUrl} size="sm" />
        <span className="min-w-0">
          <span className="block font-medium sm:truncate">{row.rep.ballotName}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {party ?? "Sem partido informado"}
            {row.justifiedAbsences > 0
              ? ` · ${row.justifiedAbsences} ${row.justifiedAbsences === 1 ? "falta justificada" : "faltas justificadas"}`
              : ""}
            {row.rep.term.note ? ` · ${row.rep.term.note}` : ""}
          </span>
          {/* No celular, os três critérios numa linha só. */}
          <span className="mt-1 block text-xs text-muted-foreground sm:hidden">
            Presença {pct(row.presence.rate)} · Votações {pct(voting)}
            {row.voting.exemptNote ? " (preside)" : ""} · {proposalsLabel(row.proposals.count)}
          </span>
        </span>
        <Cell value={pct(row.presence.rate)} rate={row.presence.rate} label="Presença" />
        <Cell
          value={row.voting.exemptNote ? `${pct(voting)} · preside` : pct(voting)}
          rate={voting}
          label="Votações"
          title={row.voting.exemptNote}
        />
        <Cell
          value={row.proposals.count.toLocaleString("pt-BR")}
          rate={row.proposals.relative}
          label="Proposições"
        />
        <span className="text-right">
          <span className="figure block text-2xl text-foreground">{row.score}</span>
          <span className="sr-only">pontos no índice de atividade</span>
        </span>
      </Link>
    </li>
  );
}

function Cell({
  value,
  rate,
  label,
  title,
}: {
  value: string;
  rate: number | null;
  label: string;
  title?: string;
}) {
  return (
    <span className="hidden sm:block" title={title}>
      <span className="sr-only">{label}: </span>
      <span className="block text-sm tabular-nums">{value}</span>
      <span className="mt-1.5 block">
        <Meter value={rate} />
      </span>
    </span>
  );
}

export function ActivityRanking({
  data,
  order,
  basePath,
}: {
  data: ActivityRankingData;
  order: ActivityOrder;
  basePath: string;
}) {
  const { rows, period, totals, criteria } = data;
  if (rows.length === 0 || !period) return null;
  const top = rows.filter((r) => r.rank === 1);
  const list = ordered(rows, order);
  const from = formatDay(new Date(`${period.from}T12:00:00Z`));
  const to = formatDay(new Date(`${period.to}T12:00:00Z`));
  const exemptions = CAMARA_PRESIDENCY.filter((e) =>
    rows.some((r) => r.rep.slug === e.slug && r.voting.exemptNote),
  );

  return (
    <PageSection
      anchor="ranking"
      id="atividade"
      label="Atividade na Câmara"
      title={
        <>
          Quem mais <span className="text-accent-strong">trabalha</span> no plenário
        </>
      }
      description={
        <>
          Presença, votações e proposições registradas pela Câmara de {from} a {to}, com a mesma
          régua para todos. Mede atividade registrada, não a qualidade nem a posição política de
          ninguém.
        </>
      }
    >
      <div className="space-y-8">
        <Highlight row={top[0]!} tiedWith={top.slice(1)} />

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xl font-semibold tracking-tight">
              Os {rows.length} vereadores no plenário
            </h3>
            <nav aria-label="Ordenar o ranking por" className="flex flex-wrap gap-2">
              {ACTIVITY_ORDERS.filter(
                (o) =>
                  !o.value ||
                  (o.value === "presenca" && criteria.presence) ||
                  (o.value === "votacoes" && criteria.voting) ||
                  (o.value === "proposicoes" && criteria.proposals),
              ).map((o) => {
                const active = o.value === order;
                return (
                  <Link
                    key={o.value}
                    href={
                      o.value ? `${basePath}?atividade=${o.value}#ranking` : `${basePath}#ranking`
                    }
                    aria-current={active ? "true" : undefined}
                    scroll={false}
                    className={`h-9 rounded-full px-4 text-sm leading-9 transition-colors ${
                      active
                        ? "bg-foreground font-medium text-background"
                        : "border border-border bg-surface hover:bg-muted"
                    }`}
                  >
                    {o.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="hidden grid-cols-[2.5rem_auto_minmax(0,1.3fr)_repeat(3,minmax(0,1fr))_4rem] gap-x-5 px-5 text-xs text-muted-foreground sm:grid">
            <span>Posição</span>
            <span className="size-9" />
            <span>Vereador(a)</span>
            <span>Presença</span>
            <span>Votações</span>
            <span>Proposições</span>
            <span className="text-right">Índice</span>
          </div>
          <ol aria-label="Ranking de atividade" className="row-plain">
            {list.map(({ row, pos }) => (
              <RankRow key={row.id} row={row} pos={pos} />
            ))}
          </ol>
          {data.unlistedReps.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Fora da ordem:{" "}
              {data.unlistedReps.map((r, i) => (
                <span key={r.id}>
                  {i > 0 ? (i === data.unlistedReps.length - 1 ? " e " : ", ") : ""}
                  <Link href={`/representantes/${r.slug}`} className="underline">
                    {r.ballotName}
                  </Link>
                </span>
              ))}
              . {data.unlistedReps.length === 1 ? "Não aparece" : "Não aparecem"} em nenhuma lista
              de presença nem votação da Câmara no período, como acontece com titular licenciado
              cuja vaga está com suplente.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8 border-t border-border pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <h3 className="text-xl font-semibold tracking-tight">Como calculamos</h3>
            <ol className="space-y-3 text-muted-foreground">
              <li>
                <strong className="font-medium text-foreground">Presença:</strong> sessões em que a
                Câmara registrou o vereador como presente, sobre as sessões com lista de presença
                publicada ({totals.sessionsWithAttendance} de {totals.sessions}). Falta justificada
                não conta como ausência: aquela sessão sai da conta de presença e de votações do
                vereador. Vale a justificativa publicada pela Câmara; quando ela ainda não está na
                página da sessão e chegou ao portal por outro meio, o perfil mostra
                &quot;justificativa informada&quot;.
              </li>
              <li>
                <strong className="font-medium text-foreground">Votações:</strong> votações nominais
                em que registrou voto (favorável, contra ou abstenção), sobre as {totals.ballots}{" "}
                votações do período. Faltar à sessão sem justificativa conta como votação perdida;
                impedimento legal não conta.
              </li>
              <li>
                <strong className="font-medium text-foreground">Proposições:</strong> requerimentos,
                moções, pedidos de informação, projetos e emendas com o nome do vereador como autor
                ou coautor, divididos pelas sessões em que estava em exercício. Quem tem mais vale
                100; os demais, em proporção. Atas, correspondências e matérias do Executivo ficam
                de fora.
              </li>
              <li>
                <strong className="font-medium text-foreground">Índice:</strong> média simples dos
                três critérios, de 0 a 100. Suplentes e quem assumiu no meio do mandato contam só a
                partir da posse.
              </li>
              {exemptions.map((e) => (
                <li key={e.slug}>
                  <strong className="font-medium text-foreground">Presidência:</strong> {e.name},{" "}
                  {e.role.charAt(0).toLocaleLowerCase("pt-BR") + e.role.slice(1)}, conduz as sessões
                  e a Câmara registra &quot;não votou&quot; para quem preside. Nesse caso, estar na
                  condução da votação conta como participação, para não punir nem favorecer.{" "}
                  <SourceLink href={e.sourceUrl} label={e.sourceLabel} />
                </li>
              ))}
            </ol>
          </div>
          <div className="space-y-4">
            <h3 className="text-xl font-semibold tracking-tight">De onde vêm os números</h3>
            <p className="text-muted-foreground">
              Das páginas públicas de cada sessão da Câmara Municipal de Gravataí, trazidas ao
              portal uma a uma. O período cresce à medida que novas sessões entram, então o ranking
              muda. Cada número leva ao perfil do vereador, com sessão por sessão e voto por voto.
            </p>
            <details className="group border-y border-border">
              <summary className="cursor-pointer list-none py-4 font-medium marker:hidden">
                {totals.sessions} sessões consideradas
                <span className="ml-2 text-muted-foreground group-open:hidden">· ver lista</span>
              </summary>
              <ul className="border-t border-border">
                {data.sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-3 last:border-b-0"
                  >
                    <span>
                      {formatDay(s.date)}
                      <span className="text-muted-foreground">
                        {" · "}
                        {s.kind}
                        {s.hasAttendance ? " · com lista de presença" : ""}
                      </span>
                    </span>
                    <SourceLink href={s.sourceUrl} label="Página da sessão" />
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </div>
    </PageSection>
  );
}
