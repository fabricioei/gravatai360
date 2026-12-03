import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { feedFilterSchema } from "@g360/shared";
import { HeroArt } from "@/components/hero-art";
import { SectionHeading } from "@/components/section-heading";
import { SmartSearch } from "@/components/smart-search";
import { IndicatorCard } from "@/components/indicator-card";
import { FeedList } from "@/components/feed";
import { FeedFilters } from "@/components/feed-filters";
import { getFeed, getHomeIndicators } from "@/lib/data";
import { HOME_INDICATORS, SHORTCUTS } from "@/lib/site";

// Só a página inicial declara canonical "/" (filtros da linha do tempo não viram páginas separadas).
// No layout, isso fazia todas as páginas apontarem para a inicial.
export const metadata = { alternates: { canonical: "/" } };

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function HomePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  const parsed = feedFilterSchema.safeParse({
    type: str("tipo"),
    topic: str("assunto"),
    from: str("de"),
    to: str("ate"),
  });
  const filter = parsed.success ? parsed.data : {};

  const [indicators, feed] = await Promise.all([
    getHomeIndicators(HOME_INDICATORS.map((i) => i.key)).catch(() => []),
    getFeed({ ...filter, take: 20 }).catch(() => []),
  ]);
  const byKey = new Map(indicators.map((i) => [i.key, i]));

  return (
    <>
      {/* Área principal */}
      <section className="relative isolate overflow-hidden text-white" aria-labelledby="hero-title">
        <HeroArt />
        <div className="container-page relative pb-24 pt-14 sm:pb-32 sm:pt-24 lg:pt-28">
          <p className="inline-flex items-center gap-2 text-[0.8125rem] font-medium text-white/70">
            <ShieldCheck className="size-4 text-brand-teal" aria-hidden="true" />
            Independente · Apartidário · Gratuito
          </p>
          <h1
            id="hero-title"
            className="mt-5 max-w-4xl text-balance text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-6xl lg:text-[4.25rem]"
          >
            Gravataí mais transparente, participativa e próxima de você.
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-white/70 sm:text-xl">
            Acompanhe a gestão pública, entenda as decisões e participe do futuro da nossa cidade.
          </p>
          <div className="mt-9 max-w-2xl [&_a]:border-white/15 [&_a]:bg-transparent [&_a]:text-white/75 [&_a:hover]:border-white/40 [&_a:hover]:text-white [&_input]:border-transparent">
            <SmartSearch />
          </div>
        </div>
      </section>

      {/* Atalhos principais: um único painel com divisórias finas */}
      <section className="container-page relative -mt-12 sm:-mt-16" aria-labelledby="atalhos">
        <h2 id="atalhos" className="sr-only">
          Atalhos principais
        </h2>
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
          {SHORTCUTS.map(({ href, label, description, icon: Icon }) => (
            <li key={href} className="bg-surface">
              <Link
                href={href}
                className="group flex h-full min-h-16 items-center gap-3 px-4 py-3 transition-colors sm:min-h-32 sm:flex-col sm:items-stretch sm:p-6 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Icon
                  className="size-5 shrink-0 text-accent-strong"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="min-w-0 sm:mt-auto">
                  <span className="flex items-center justify-between gap-2 text-[0.9375rem] font-medium leading-tight sm:text-base">
                    {label}
                    <ArrowUpRight
                      className="hidden size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 sm:block"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 hidden text-sm leading-snug text-muted-foreground sm:block">
                    {description}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Indicadores financeiros */}
      <section className="container-page mt-20 sm:mt-28" aria-labelledby="indicadores">
        <SectionHeading
          id="indicadores"
          eyebrow="Dinheiro público"
          title="Indicadores financeiros"
          description="Cada número traz período de referência, fonte, data de atualização e metodologia."
          action={{ href: "/transparencia", label: "Ver transparência" }}
        />
        <ul className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-3">
          {HOME_INDICATORS.map((ind) => {
            const row = byKey.get(ind.key);
            return (
              <li key={ind.key} className="bg-surface">
                <IndicatorCard
                  label={ind.label}
                  data={row ? { ...row, value: row.value.toString(), label: ind.label } : undefined}
                />
              </li>
            );
          })}
        </ul>
      </section>

      {/* Feed de acontecimentos */}
      <section
        id="feed"
        className="container-page mt-20 scroll-mt-20 sm:mt-28"
        aria-labelledby="feed-title"
      >
        <SectionHeading
          id="feed-title"
          eyebrow="Linha do tempo"
          title="O que está acontecendo"
          description="Leis, projetos, votações, licitações, obras e respostas, em ordem cronológica."
        />
        <div className="mt-8">
          <FeedFilters
            current={{ tipo: str("tipo"), assunto: str("assunto"), de: str("de"), ate: str("ate") }}
          />
        </div>
        <div className="mt-6">
          <FeedList items={feed} />
        </div>
      </section>
    </>
  );
}
