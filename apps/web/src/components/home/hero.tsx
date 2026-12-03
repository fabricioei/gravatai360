import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatBRL } from "@g360/shared";
import { SmartSearch } from "@/components/smart-search";
import { formatPercent } from "@/components/rreo";

export interface HeroRevenue {
  exercicio: number;
  periodo: number;
  previsto: number | null;
  arrecadado: number | null;
  /** "% (c/a)" informado no próprio relatório. */
  percentual: number | null;
  anterior: number | null;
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

/** Valor abreviado para leitura rápida; o valor exato vai no atributo e na página de origem. */
function Money({ value, className }: { value: number; className?: string }) {
  return (
    <data value={value} title={formatBRL(value)} className={className}>
      {formatShortBRL(value)}
    </data>
  );
}

/**
 * Área principal: a manchete é o propósito do portal; a faixa de baixo é o dado oficial mais
 * recente (RREO). Sem relatório coletado a faixa simplesmente não existe — nada é simulado.
 */
export function HomeHero({ revenue }: { revenue: HeroRevenue | null }) {
  const pct = revenue?.percentual ?? null;
  return (
    <section
      className="relative isolate overflow-hidden bg-brand-navy text-white"
      aria-labelledby="hero-title"
    >
      {/* O giro do logo, em traço fino, como marca-d'água. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        className="enter-fade pointer-events-none absolute -right-[18vw] -top-[10vw] -z-10 w-[78vw] max-w-[60rem] text-white/[0.045] sm:-right-[8vw]"
        style={{ "--d": "200ms" } as React.CSSProperties}
      >
        <path
          d="M318 118A150 150 0 1 0 350 210H228"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="178" cy="210" r="4" className="fill-brand-teal" fillOpacity="0.9" />
      </svg>

      <div className="container-page pb-10 pt-12 sm:pt-20 lg:pt-28">
        <p
          className="enter-fade label-mono flex items-center gap-2.5 text-white/60"
          style={{ "--d": "120ms" } as React.CSSProperties}
        >
          <span className="size-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
          Independente · Apartidário · Gratuito
        </p>

        <h1 id="hero-title" className="enter display mt-6 max-w-[15ch] text-balance sm:mt-8">
          Gravataí mais transparente,{" "}
          <span className="text-white/55">participativa e próxima de você.</span>
        </h1>

        <div className="mt-8 grid gap-8 sm:mt-12 lg:grid-cols-12 lg:items-end lg:gap-10">
          <p
            className="enter min-w-0 max-w-md text-pretty text-lg leading-relaxed text-white/70 lg:col-span-4"
            style={{ "--d": "80ms", "--rise": "8px" } as React.CSSProperties}
          >
            Acompanhe a gestão pública, entenda as decisões e participe do futuro da nossa cidade.
          </p>
          <div
            className="enter min-w-0 lg:col-span-8 [&_a]:border-white/15 [&_a]:bg-transparent [&_a]:text-white/75 [&_a:hover]:border-white/40 [&_a:hover]:text-white [&_input]:border-transparent dark:[&_input]:border-white/15"
            style={{ "--d": "140ms", "--rise": "8px" } as React.CSSProperties}
          >
            <SmartSearch />
          </div>
        </div>

        {revenue && revenue.arrecadado !== null && (
          <div
            className="enter-fade mt-14 border-t border-white/15 pt-6 sm:mt-20"
            style={{ "--d": "260ms" } as React.CSSProperties}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="label-mono text-white/60">
                Receita da Prefeitura · até o {revenue.periodo}º bimestre de {revenue.exercicio}
              </h2>
              <Link
                href="/transparencia/receitas"
                className="group inline-flex items-center gap-1 text-sm text-white/80 underline-offset-4 hover:text-white hover:underline"
              >
                Ver por categoria
                <ArrowUpRight
                  className="size-4 transition-transform duration-200 ease-[var(--ease-out)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
            <dl className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <dt className="text-sm text-white/60">Arrecadado no ano</dt>
                <dd className="figure mt-2 text-[2.75rem] sm:text-5xl lg:text-6xl">
                  <Money value={revenue.arrecadado} />
                </dd>
              </div>
              {revenue.previsto !== null && (
                <div>
                  <dt className="text-sm text-white/60">Previsto para o ano</dt>
                  <dd className="figure mt-2 text-3xl text-white/90 sm:text-4xl lg:mt-5">
                    <Money value={revenue.previsto} />
                  </dd>
                </div>
              )}
              {revenue.anterior !== null && (
                <div>
                  <dt className="text-sm text-white/60">
                    Mesmo período de {revenue.exercicio - 1}
                  </dt>
                  <dd className="figure mt-2 text-3xl text-white/90 sm:text-4xl lg:mt-5">
                    <Money value={revenue.anterior} />
                  </dd>
                </div>
              )}
            </dl>
            {pct !== null && (
              <div className="mt-8">
                <div
                  className="h-1 overflow-hidden rounded-full bg-white/10"
                  role="img"
                  aria-label={`${formatPercent(pct)} do previsto para o ano já arrecadado`}
                >
                  <div
                    className="grow-x h-full rounded-full bg-brand-teal"
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                  />
                </div>
                <p className="label-mono mt-3 flex justify-between gap-4 text-white/60">
                  <span>
                    <span className="text-white">{formatPercent(pct)}</span> do previsto, segundo o
                    relatório
                  </span>
                  <span className="hidden sm:inline">Fonte: SICONFI, Tesouro Nacional</span>
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
