import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import {
  REPORT_CATEGORY,
  VOTE_ORDER,
  formatBRL,
  formatDay,
  tallyVotes,
  type VoteChoice,
} from "@g360/shared";
import { SmartSearch } from "@/components/smart-search";
import { formatPercent } from "@/components/rreo";
import { VOTE_COLOR } from "@/components/bill/scoreboard";
import { projectTitle } from "@/components/legislative";

export interface HeroRevenue {
  exercicio: number;
  periodo: number;
  previsto: number | null;
  arrecadado: number | null;
  /** "% (c/a)" informado no próprio relatório. */
  percentual: number | null;
  anterior: number | null;
}

export interface HeroVote {
  project: { id: string; kind: string; number: number; year: number; summary: string };
  votedAt: Date;
  result: string | null;
  choices: VoteChoice[];
}

export interface HeroReport {
  /** Protocolo público (ou id) usado no endereço da ocorrência. */
  id: string;
  title: string | null;
  category: keyof typeof REPORT_CATEGORY;
  locationHint: string | null;
  supports: number;
}

const short = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  minimumSignificantDigits: 3,
  maximumSignificantDigits: 3,
});
/** "R$ 1,18 bi": três algarismos significativos, sem arredondar além disso. */
export const formatShortBRL = (v: number) => short.format(v);

function resultTone(result: string | null) {
  if (result && /aprovad/i.test(result)) return "text-success";
  if (result && /rejeitad/i.test(result)) return "text-danger";
  return "text-muted-foreground";
}

/** Última votação da Câmara: resultado, barra de votos, números e o convite para opinar. */
function VoteCard({ vote }: { vote: HeroVote }) {
  const t = tallyVotes(vote.choices);
  const others = t.total - t.counts.YES - t.counts.NO;
  const href = `/projetos-de-lei/${vote.project.id}`;
  return (
    <article data-reveal className="glass p-5 sm:p-6">
      <p className={`flex items-center gap-2 text-xs font-semibold ${resultTone(vote.result)}`}>
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        {vote.result ?? "Votação"} · {formatDay(vote.votedAt, { day: "numeric", month: "long" })}
      </p>
      <h3 className="mt-2 text-[1.375rem] font-semibold leading-tight tracking-[-0.03em]">
        <Link href={href} className="hover:underline hover:underline-offset-4">
          {projectTitle(vote.project)}
        </Link>
      </h3>
      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
        {vote.project.summary}
      </p>
      <div
        className="mt-4 flex h-2 gap-[3px] overflow-hidden rounded-full"
        role="img"
        aria-label={`${t.counts.YES} favoráveis, ${t.counts.NO} contrários, ${others} outros`}
      >
        {VOTE_ORDER.filter((k) => t.counts[k]).map((k) => (
          <span
            key={k}
            data-grow
            className={`h-full ${VOTE_COLOR[k]}`}
            style={{ width: `${(t.counts[k] / t.total) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-3 flex gap-6">
        {[
          ["a favor", t.counts.YES],
          ["contra", t.counts.NO],
          ["outros", others],
        ].map(([label, n]) => (
          <div key={label as string} className="flex flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
              className="text-3xl font-semibold tabular-nums tracking-[-0.04em]"
              data-count={n as number}
            >
              {n}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link
          href={`${href}#opiniao`}
          className="press inline-flex h-11 items-center justify-center rounded-xl bg-foreground text-sm font-medium text-background"
        >
          Dar minha opinião
        </Link>
        <Link
          href={`${href}#votacoes`}
          className="press inline-flex h-11 items-center justify-center rounded-xl bg-muted text-sm font-medium"
        >
          Ver os votos
        </Link>
      </div>
    </article>
  );
}

function RevenueCard({ revenue }: { revenue: HeroRevenue }) {
  const pct = revenue.percentual;
  return (
    <article data-reveal className="glass p-5 sm:p-6">
      <h3 className="text-xs font-medium text-muted-foreground">
        A Prefeitura arrecadou em {revenue.exercicio}
      </h3>
      <p className="mt-1.5 text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums">
        <data value={revenue.arrecadado ?? 0} title={formatBRL(revenue.arrecadado ?? 0)}>
          {formatShortBRL(revenue.arrecadado ?? 0)}
        </data>
      </p>
      {pct !== null && (
        <>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${formatPercent(pct)} do previsto para o ano`}
          >
            <div
              data-grow
              className="h-full rounded-full bg-accent-strong"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-muted-foreground">
            {formatPercent(pct)}
            {revenue.previsto !== null && <> dos {formatShortBRL(revenue.previsto)} previstos</>} ·
            até o {revenue.periodo}º bimestre · SICONFI
          </p>
        </>
      )}
      <Link
        href="/transparencia/receitas"
        className="group mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-strong"
      >
        De onde vem o dinheiro
        <ArrowUpRight
          className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    </article>
  );
}

function ReportCard({ report }: { report: HeroReport }) {
  return (
    <article data-reveal className="glass p-5 sm:p-6">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <MapPin className="size-3.5" aria-hidden="true" /> No bairro
        {report.locationHint ? ` · ${report.locationHint}` : ""}
      </p>
      <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.025em]">
        <Link
          href={`/meu-bairro/ocorrencias/${report.id}`}
          className="hover:underline hover:underline-offset-4"
        >
          {report.title ?? REPORT_CATEGORY[report.category]}
        </Link>
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {report.supports === 1 ? "1 vizinho apoiou" : `${report.supports} vizinhos apoiaram`}
      </p>
    </article>
  );
}

/**
 * Abertura: manchete curta, convite para agir e um "palco" com o que está acontecendo agora,
 * em cartões de vidro sobre uma malha de cores suaves. Cada cartão só aparece se houver dado oficial
 * ou registro real por trás; nada é simulado.
 */
export function HomeHero({
  revenue,
  vote,
  report,
}: {
  revenue: HeroRevenue | null;
  vote: HeroVote | null;
  report: HeroReport | null;
}) {
  const hasRevenue = revenue !== null && revenue.arrecadado !== null;
  return (
    <section className="container-page pt-10 text-center sm:pt-20" aria-labelledby="hero-title">
      <p data-reveal className="pill">
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        Independente · apartidário · gratuito
      </p>
      <h1
        id="hero-title"
        data-reveal
        className="mx-auto mt-6 max-w-[13ch] text-balance text-[3.25rem] font-semibold leading-[0.95] tracking-[-0.055em] sm:text-7xl lg:text-[5.75rem]"
      >
        A cidade, <span className="text-gradient">do seu lado.</span>
      </h1>
      <p
        data-reveal
        className="mx-auto mt-5 max-w-[46ch] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-xl"
      >
        Veja como cada vereador votou, para onde vai o dinheiro e o que acontece no seu bairro.
        Simples, claro e sempre com a fonte oficial.
      </p>
      <div
        data-reveal
        className="mt-8 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center"
      >
        <Link
          href="/projetos-de-lei"
          className="press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 font-medium text-background"
        >
          Ver as votações <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <Link
          href="/participacao"
          className="press inline-flex h-12 items-center justify-center rounded-full border border-border bg-surface px-6 font-medium"
        >
          Dar minha opinião
        </Link>
      </div>

      <div className="relative isolate mt-12 overflow-hidden rounded-[1.75rem] bg-[#eef3f7] p-4 text-left sm:mt-16 sm:rounded-[2rem] sm:p-8 lg:p-12 dark:bg-muted">
        <div className="mesh -z-10" aria-hidden="true" />
        <h2 className="sr-only">Agora na cidade</h2>
        <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
          <div className="min-w-0 space-y-4 lg:col-span-6 lg:space-y-6">
            {vote && <VoteCard vote={vote} />}
            <div className="glass p-5 sm:p-6">
              <p className="mb-3 text-xs font-medium text-muted-foreground">
                Pergunte sobre Gravataí
              </p>
              <SmartSearch />
            </div>
          </div>
          {(hasRevenue || report) && (
            <div className="min-w-0 space-y-4 lg:col-span-5 lg:col-start-8 lg:space-y-6 lg:pt-12">
              {hasRevenue && <RevenueCard revenue={revenue} />}
              {report && <ReportCard report={report} />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Três portas de entrada, em blocos grandes e calmos. */
export function HomeDoors() {
  const doors = [
    {
      href: "/vereadores",
      title: "Como votou o seu vereador",
      text: "Placar de cada votação, voto a voto, com a ata oficial.",
      tone: "bg-muted",
    },
    {
      href: "/transparencia",
      title: "Para onde vai o dinheiro",
      text: "Receitas, gastos e contratos da Prefeitura, explicados.",
      tone: "bg-[#eef5ff] dark:bg-muted",
    },
    {
      href: "/meu-bairro",
      title: "O que acontece no seu bairro",
      text: "Registre problemas e veja o que os vizinhos apoiam.",
      tone: "bg-[#fff6e6] dark:bg-muted",
    },
  ];
  return (
    <section className="container-page mt-24 sm:mt-36" aria-labelledby="portas">
      <div className="text-center">
        <h2 id="portas" data-reveal className="display-2 mx-auto max-w-[16ch]">
          Tudo o que importa, em três toques.
        </h2>
        <p data-reveal className="mt-4 text-lg text-muted-foreground">
          Sem juridiquês. Sem planilha. Só o que muda na sua vida.
        </p>
      </div>
      <ul data-stagger className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-3">
        {doors.map((d) => (
          <li key={d.href}>
            <Link
              href={d.href}
              className={`group flex h-full min-h-56 flex-col rounded-[1.75rem] p-7 transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-1 sm:min-h-72 sm:p-8 ${d.tone}`}
            >
              <span
                className="grid size-12 place-items-center rounded-2xl bg-surface shadow-soft"
                aria-hidden="true"
              >
                <ArrowUpRight className="size-5 text-accent-strong transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
              <span className="mt-auto block pt-10 text-[1.625rem] font-semibold leading-[1.1] tracking-[-0.035em]">
                {d.title}
              </span>
              <span className="mt-2 block text-[0.9375rem] leading-relaxed text-muted-foreground">
                {d.text}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
