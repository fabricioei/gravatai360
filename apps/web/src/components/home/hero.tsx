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
import { plainProjectTitle, voteSentence } from "@/components/legislative";
import { CityPicture, PhotoCredit } from "@/components/city-photo";
import { CITY_PHOTOS } from "@/lib/city-photos";
import { IndexList } from "@/components/index-list";
import { SHORTCUTS } from "@/lib/site";
import { SPLIT } from "./split";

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

export interface HeroPrice {
  procurementId: string;
  description: string;
  pricePct: number;
  paid: number;
  median: number;
  unit: string | null;
  /** Quantos itens estão acima da referência no total. */
  total: number;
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
          {plainProjectTitle(vote.project)}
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
    <article data-reveal className="fit-box py-8">
      <h3 className="text-xs font-medium text-muted-foreground">
        A Prefeitura arrecadou em {revenue.exercicio}
      </h3>
      <p className="fit-figure mt-1.5 font-semibold leading-none tracking-[-0.05em] tabular-nums [--fit-max:2.75rem]">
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

export interface HeroPayroll {
  monthly: number;
  /** "Prefeitura + Câmara · 12 meses até agosto de 2026". */
  label: string;
}

function PayrollCard({ payroll }: { payroll: HeroPayroll }) {
  return (
    <article data-reveal className="fit-box py-8">
      <h3 className="text-xs font-medium text-muted-foreground">Custo da folha por mês</h3>
      <p className="fit-figure mt-1.5 font-semibold leading-none tracking-[-0.05em] tabular-nums [--fit-max:2.75rem]">
        <data value={payroll.monthly} title={formatBRL(payroll.monthly)}>
          {formatShortBRL(payroll.monthly)}
        </data>
      </p>
      <p className="mt-4 text-xs text-muted-foreground">{payroll.label} · RGF</p>
      <Link
        href="/folha"
        className="group mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-strong"
      >
        Quanto ganha cada cargo
        <ArrowUpRight
          className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    </article>
  );
}

const brlUnit = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pctWhole = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/** O item comprado com a maior diferença sobre a mediana do RS, com a ressalva sempre à vista. */
function PriceCard({ price }: { price: HeroPrice }) {
  const name = price.description
    .replace(/\(conforme termo de refer[eê]ncia\)/i, "")
    .trim()
    .replace(/\.$/, "");
  const unit = price.unit ? ` / ${price.unit}` : "";
  return (
    <article data-reveal className="py-8">
      <p className="text-xs font-semibold text-danger">
        +{pctWhole.format(price.pricePct)}% acima da referência
      </p>
      <h3 className="mt-2 text-[1.375rem] font-semibold leading-tight tracking-[-0.03em]">
        <Link
          href={`/licitacoes/${price.procurementId}`}
          className="hover:underline hover:underline-offset-4"
        >
          {name}
        </Link>
      </h3>
      <dl className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 min-[400px]:gap-4">
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-muted-foreground">pago em Gravataí</dt>
          <dd className="whitespace-nowrap text-xl font-semibold tabular-nums tracking-[-0.04em] sm:text-2xl">
            {brlUnit.format(price.paid)}
            <span className="text-sm font-normal text-muted-foreground">{unit}</span>
          </dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-muted-foreground">mediana no RS</dt>
          <dd className="whitespace-nowrap text-xl font-semibold tabular-nums tracking-[-0.04em] sm:text-2xl">
            {brlUnit.format(price.median)}
            <span className="text-sm font-normal text-muted-foreground">{unit}</span>
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Acima da mediana não é prova de irregularidade: especificação, quantidade e frete mudam o
        preço. LicitaCon, TCE-RS.
      </p>
      <Link
        href="/licitacoes/precos"
        className="group mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-strong"
      >
        {price.total === 1
          ? "Ver o item acima da referência"
          : `Ver os ${price.total} itens acima da referência`}
        <ArrowUpRight
          className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    </article>
  );
}

const SMALL_WORDS = new Set(["de", "da", "do", "das", "dos", "e"]);

/**
 * O local é digitado pelo cidadão ("av los angeles gravatai"): tira o nome da cidade, que é óbvio aqui,
 * e põe iniciais maiúsculas quando veio tudo em minúsculas. Não muda o que foi digitado, só a exibição.
 */
export function tidyPlace(hint: string) {
  let s = hint
    .trim()
    .replace(/[\s,–-]*(?<!\p{L})gravata[ií](?!\p{L})([\s,/–-]*rs)?\.?$/iu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (s && s === s.toLocaleLowerCase("pt-BR"))
    s = s
      .split(" ")
      .map((w, i) =>
        i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toLocaleUpperCase("pt-BR") + w.slice(1),
      )
      .join(" ");
  return s;
}

function ReportCard({ report }: { report: HeroReport }) {
  const place = report.locationHint ? tidyPlace(report.locationHint) : "";
  return (
    <article data-reveal className="py-8">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <MapPin className="size-3.5" aria-hidden="true" /> No bairro
        {place ? ` · ${place}` : ""}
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
 * O fato mais recente numa linha, ainda na primeira tela do celular: a última votação (com o placar) ou,
 * sem votação, o maior preço acima da referência. Só dado real; sem nenhum dos dois, não aparece.
 */
function HeroFact({ vote, price }: { vote: HeroVote | null; price: HeroPrice | null }) {
  let label: string;
  let text: string;
  let href: string;
  if (vote) {
    const t = tallyVotes(vote.choices);
    label = `Câmara · ${formatDay(vote.votedAt, { day: "numeric", month: "long" })}`;
    text = `${voteSentence(vote.project, vote.result, t.counts.YES, t.counts.NO)}. Veja como votou cada vereador.`;
    href = `/projetos-de-lei/${vote.project.id}#votacoes`;
  } else if (price) {
    label = "Compras da Prefeitura";
    text = `${price.total} itens comprados acima do preço de referência do RS`;
    href = "/licitacoes/precos";
  } else return null;
  return (
    <Link
      href={href}
      data-reveal
      className="group mt-7 flex max-w-xl items-start gap-3 border-t border-white/25 pt-4 text-white"
    >
      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#7fe3d6]" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-white/75">{label}</span>
        <span className="mt-0.5 block text-pretty text-[0.9375rem] font-medium leading-snug group-hover:underline group-hover:underline-offset-4">
          {text}
        </span>
      </span>
      <ArrowRight className="mt-5 size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/**
 * Abertura: foto da cidade de ponta a ponta (licença livre, com crédito), com a manchete e o convite
 * para agir sobre ela; logo abaixo, o que está acontecendo agora, em colunas separadas por fios finos.
 * Cada coluna só aparece se houver dado oficial ou registro real por trás; nada é simulado.
 */
export function HomeHero({
  revenue,
  vote,
  report,
  payroll = null,
  price = null,
}: {
  revenue: HeroRevenue | null;
  vote: HeroVote | null;
  report: HeroReport | null;
  payroll?: HeroPayroll | null;
  price?: HeroPrice | null;
}) {
  const hasRevenue = revenue !== null && revenue.arrecadado !== null;
  // No máximo três colunas, todas com dado real, na ordem do que mais gera conversa: a última votação,
  // o maior preço acima da referência, o problema mais apoiado do bairro; folha e receita completam.
  const columns = [
    vote && <VoteCard key="vote" vote={vote} />,
    price && <PriceCard key="price" price={price} />,
    report && <ReportCard key="report" report={report} />,
    payroll && <PayrollCard key="payroll" payroll={payroll} />,
    hasRevenue && <RevenueCard key="revenue" revenue={revenue} />,
  ]
    .filter(Boolean)
    .slice(0, 3);
  const gridCols = ["", "", "lg:grid-cols-2", "lg:grid-cols-3"][columns.length] ?? "lg:grid-cols-3";
  const photo = CITY_PHOTOS.itacolomi;
  return (
    <>
      <section
        aria-labelledby="hero-title"
        className="relative isolate flex min-h-[min(70svh,40rem)] items-end overflow-hidden bg-[#0b192c] text-white sm:min-h-[34rem] lg:min-h-[min(78svh,40rem)]"
      >
        <CityPicture
          photo={photo}
          priority
          sizes="(min-width: 64rem) max(100vw, 2020px), max(100vw, 1740px)"
          portraitSizes="160vw"
          className="absolute inset-0 -z-20 size-full object-cover object-[62%_50%]"
        />
        {/* Véu escuro para a leitura do texto sobre a foto (contraste AA garantido no canto do texto). */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(5_12_22/0.92)_0%,rgb(5_12_22/0.7)_38%,rgb(5_12_22/0.15)_75%,rgb(5_12_22/0.05)_100%)] sm:bg-[linear-gradient(to_top,rgb(5_12_22/0.9)_0%,rgb(5_12_22/0.55)_45%,rgb(5_12_22/0)_80%),linear-gradient(to_right,rgb(5_12_22/0.55)_0%,rgb(5_12_22/0)_60%)]"
        />
        <div className="container-page w-full pb-8 pt-20 sm:pb-16 sm:pt-28 lg:pb-20">
          <p
            data-reveal
            className="inline-flex items-center gap-2 rounded-full border border-white/30 px-3.5 py-1.5 text-[0.8125rem] font-medium text-white"
          >
            <span className="size-1.5 rounded-full bg-[#7fe3d6]" aria-hidden="true" />
            Independente · apartidário · gratuito
          </p>
          <h1
            id="hero-title"
            data-reveal
            className="mt-6 max-w-[12ch] text-balance text-[3.25rem] font-semibold leading-[0.95] tracking-[-0.055em] sm:text-7xl lg:text-[6rem]"
          >
            A cidade, <span className="text-[#7fe3d6]">do seu lado.</span>
          </h1>
          <p
            data-reveal
            className="mt-5 max-w-[44ch] text-pretty text-[1.0625rem] leading-relaxed text-white/90 sm:text-xl"
          >
            Veja como cada vereador votou, para onde vai o dinheiro e o que acontece no seu bairro.
            Simples, claro e sempre com a fonte oficial.
          </p>
          <div
            data-reveal
            className="mt-8 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center"
          >
            <Link
              href="/projetos-de-lei"
              className="press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 font-medium text-[#0b192c]"
            >
              Ver as votações <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/participacao"
              className="press inline-flex h-12 items-center justify-center rounded-full border border-white/40 px-6 font-medium text-white transition-colors hover:bg-white/10"
            >
              Dar minha opinião
            </Link>
          </div>
          <HeroFact vote={vote} price={price} />
          <p className="mt-8 text-xs text-white/80 sm:absolute sm:bottom-5 sm:right-6 sm:mt-0 sm:text-right">
            {photo.caption} <PhotoCredit photo={photo} className="text-white/80" />
          </p>
        </div>
      </section>

      <section className="container-page mt-14 sm:mt-20" aria-labelledby="agora">
        <h2 id="agora" className="label-mono text-muted-foreground">
          Agora na cidade
        </h2>
        {columns.length > 0 && (
          <div
            className={`mt-4 grid grid-cols-1 border-y border-border ${gridCols} lg:divide-x lg:divide-border [&>*+*]:border-t [&>*+*]:border-border lg:[&>*+*]:border-t-0`}
          >
            {columns.map((c, i) => (
              <div key={i} className="min-w-0 lg:px-8 lg:first:pl-0 lg:last:pr-0 2xl:px-12">
                {c}
              </div>
            ))}
          </div>
        )}
        <div className="mt-10 xl:mt-14 xl:grid xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] xl:items-start xl:gap-x-20 2xl:gap-x-28">
          <div className="mb-3 xl:mb-0">
            <p className="text-lg font-semibold tracking-[-0.02em] xl:text-2xl">
              Pergunte sobre Gravataí
            </p>
            <p className="mt-2 hidden max-w-sm text-pretty leading-relaxed text-muted-foreground xl:block">
              Escreva do seu jeito. A busca procura nos dados oficiais publicados no portal.
            </p>
          </div>
          <div className="max-w-2xl xl:max-w-none">
            <SmartSearch />
          </div>
        </div>
      </section>
    </>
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
      <div className={SPLIT}>
        <div>
          <div className="max-w-2xl xl:sticky xl:top-28">
            <p className="label-mono text-muted-foreground">Comece por aqui</p>
            <h2 id="portas" data-reveal className="display-2 mt-3 max-w-[16ch]">
              Tudo o que importa, em três toques.
            </h2>
            <p data-reveal className="mt-4 text-lg text-muted-foreground">
              Sem juridiquês. Sem planilha. Só o que muda na sua vida.
            </p>
          </div>
        </div>
        <div className="min-w-0">
          {/* Celular: as portas deslizam de lado (a página fica mais curta); a partir de md, em três colunas. */}
          <ul
            data-stagger
            className="-mx-4 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:mt-12 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0 xl:mt-0 [&::-webkit-scrollbar]:hidden"
          >
            {doors.map((d) => (
              <li key={d.href} className="w-[82%] shrink-0 snap-start sm:w-[60%] md:w-auto">
                <Link
                  href={d.href}
                  className="group relative isolate flex aspect-[5/4] flex-col justify-end overflow-hidden rounded-[1.5rem] [html[data-font-large]_&]:aspect-auto [html[data-font-large]_&]:min-h-64 bg-[#0b192c] p-6 text-white md:aspect-[4/5] xl:p-6 2xl:p-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:rounded-[1.75rem] sm:p-7"
                >
                  <CityPicture
                    photo={d.photo}
                    sizes="(min-width: 80rem) 22vw, (min-width: 48rem) 32vw, 82vw"
                    className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-700 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-[1.04]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(5_12_22/0.9)_0%,rgb(5_12_22/0.55)_42%,rgb(5_12_22/0)_72%)]"
                  />
                  <span className="flex items-start justify-between gap-4">
                    <span className="text-[1.5rem] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-[1.75rem] xl:text-[1.375rem] 2xl:text-[1.75rem]">
                      {d.title}
                    </span>
                    <ArrowUpRight
                      className="mt-1 size-5 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-2 block text-[0.9375rem] leading-relaxed text-white/85">
                    {d.text}
                  </span>
                </Link>
                <p className="mt-2.5 px-1 text-xs text-muted-foreground">
                  {d.photo.caption} <PhotoCredit photo={d.photo} />
                </p>
              </li>
            ))}
          </ul>
          <HomeIndex />
        </div>
      </div>
    </section>
  );
}

/** Índice do portal: linhas numeradas em vez de uma grade de cartões (vai dentro das portas). */
function HomeIndex() {
  return (
    <div className="mt-14 sm:mt-16">
      <h3 id="atalhos" className="section-title mb-6">
        Mais atalhos
      </h3>
      <IndexList
        items={SHORTCUTS.map((s) => ({ href: s.href, title: s.label, text: s.description }))}
      />
    </div>
  );
}
