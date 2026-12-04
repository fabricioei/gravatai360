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
import { CityPhotoFigure, PhotoCredit } from "@/components/city-photo";
import { CITY_PHOTOS, photoSrc, photoSrcSet } from "@/lib/city-photos";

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
    <article data-reveal className="py-8">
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
          className="press inline-flex h-11 items-center justify-center rounded-full bg-foreground text-sm font-medium text-background"
        >
          Dar minha opinião
        </Link>
        <Link
          href={`${href}#votacoes`}
          className="press inline-flex h-11 items-center justify-center rounded-full border border-border text-sm font-medium"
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
    <article data-reveal className="py-8">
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
    <article data-reveal className="py-8">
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
 * Abertura: manchete curta, convite para agir, uma foto da cidade (licença livre, com crédito) e o
 * que está acontecendo agora, em colunas separadas por fios finos. Cada coluna só aparece se houver
 * dado oficial ou registro real por trás; nada é simulado.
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

      <CityPhotoFigure
        name="itacolomi"
        priority
        sizes="(min-width: 80rem) 1216px, 100vw"
        className="mt-12 text-left sm:mt-16"
        imgClassName="aspect-[4/3] object-[65%_50%] sm:aspect-[1920/671]"
      />

      <div className="mt-14 text-left sm:mt-20">
        <h2 className="label-mono text-muted-foreground">Agora na cidade</h2>
        {(vote || hasRevenue || report) && (
          <div className="mt-4 grid grid-cols-1 border-y border-border lg:grid-cols-3 lg:divide-x lg:divide-border [&>*+*]:border-t [&>*+*]:border-border lg:[&>*+*]:border-t-0">
            {vote && (
              <div className="min-w-0 lg:pr-8">
                <VoteCard vote={vote} />
              </div>
            )}
            {hasRevenue && (
              <div className="min-w-0 lg:px-8 lg:first:pl-0 lg:last:pr-0">
                <RevenueCard revenue={revenue} />
              </div>
            )}
            {report && (
              <div className="min-w-0 lg:pl-8">
                <ReportCard report={report} />
              </div>
            )}
          </div>
        )}
        <div className="mt-10 max-w-2xl">
          <p className="mb-3 text-lg font-semibold tracking-[-0.02em]">Pergunte sobre Gravataí</p>
          <SmartSearch />
        </div>
      </div>
    </section>
  );
}

/** Três portas de entrada, cada uma com uma foto da cidade (licença livre, com crédito). */
export function HomeDoors() {
  const doors = [
    {
      href: "/vereadores",
      title: "Como votou o seu vereador",
      text: "Placar de cada votação, voto a voto, com a ata oficial.",
      photo: CITY_PHOTOS.camara,
    },
    {
      href: "/transparencia",
      title: "Para onde vai o dinheiro",
      text: "Receitas, gastos e contratos da Prefeitura, explicados.",
      photo: CITY_PHOTOS.ponte,
    },
    {
      href: "/meu-bairro",
      title: "O que acontece no seu bairro",
      text: "Registre problemas e veja o que os vizinhos apoiam.",
      photo: CITY_PHOTOS.praca,
    },
  ];
  return (
    <section className="container-page mt-24 sm:mt-36" aria-labelledby="portas">
      <div className="max-w-2xl">
        <h2 id="portas" data-reveal className="display-2 max-w-[16ch]">
          Tudo o que importa, em três toques.
        </h2>
        <p data-reveal className="mt-4 text-lg text-muted-foreground">
          Sem juridiquês. Sem planilha. Só o que muda na sua vida.
        </p>
      </div>
      <ul data-stagger className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:mt-14 md:grid-cols-3">
        {doors.map((d) => (
          <li key={d.href}>
            <Link
              href={d.href}
              className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block overflow-hidden rounded-[1.25rem] bg-muted sm:rounded-[1.75rem]">
                {/* eslint-disable-next-line @next/next/no-img-element -- arquivos já otimizados em /fotos */}
                <img
                  src={photoSrc(d.photo, 640)}
                  srcSet={photoSrcSet(d.photo)}
                  sizes="(min-width: 48rem) 33vw, 100vw"
                  width={d.photo.width}
                  height={d.photo.height}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.03]"
                />
              </span>
              <span className="mt-5 flex items-start justify-between gap-4">
                <span className="text-[1.625rem] font-semibold leading-[1.1] tracking-[-0.035em]">
                  {d.title}
                </span>
                <ArrowUpRight
                  className="mt-1.5 size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-strong"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-2 block text-[0.9375rem] leading-relaxed text-muted-foreground">
                {d.text}
              </span>
            </Link>
            <p className="mt-3">
              <span className="sr-only">{d.photo.caption} </span>
              <PhotoCredit photo={d.photo} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
