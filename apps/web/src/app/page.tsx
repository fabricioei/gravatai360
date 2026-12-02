import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Card } from "@g360/ui";
import { feedFilterSchema } from "@g360/shared";
import { HeroArt } from "@/components/hero-art";
import { SmartSearch } from "@/components/smart-search";
import { IndicatorCard } from "@/components/indicator-card";
import { FeedList } from "@/components/feed";
import { FeedFilters } from "@/components/feed-filters";
import { getFeed, getHomeIndicators } from "@/lib/data";
import { HOME_INDICATORS, SHORTCUTS } from "@/lib/site";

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
        <div className="container-page relative py-14 sm:py-20 lg:py-24">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/80">
            <ShieldCheck className="size-3.5 text-brand-teal" aria-hidden="true" /> Independente ·
            Apartidário · Gratuito
          </p>
          <h1
            id="hero-title"
            className="mt-5 max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl"
          >
            Gravataí mais transparente, participativa e próxima de você.
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-lg text-white/75 sm:text-xl">
            Acompanhe a gestão pública, entenda as decisões e participe do futuro da nossa cidade.
          </p>
          <div className="mt-8 max-w-2xl [&_a]:border-white/15 [&_a]:bg-white/5 [&_a]:text-white/80 [&_a:hover]:text-white">
            <SmartSearch />
          </div>
        </div>
      </section>

      {/* Atalhos principais */}
      <section className="container-page -mt-6 relative" aria-labelledby="atalhos">
        <h2 id="atalhos" className="sr-only">
          Atalhos principais
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SHORTCUTS.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="group block h-full focus-visible:outline-none">
                <Card className="flex h-full min-h-28 flex-col gap-2 p-4 transition-[border-color,transform] duration-150 group-hover:-translate-y-0.5 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent/10 text-accent-strong">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-semibold leading-tight">{label}</span>
                  <span className="hidden text-sm text-muted-foreground sm:block">
                    {description}
                  </span>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Indicadores financeiros */}
      <section className="container-page mt-14" aria-labelledby="indicadores">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="indicadores" className="text-2xl font-semibold tracking-tight">
              Indicadores financeiros
            </h2>
            <p className="mt-1 text-muted-foreground">
              Cada número traz período de referência, fonte, data de atualização e metodologia.
            </p>
          </div>
          <Link
            href="/transparencia"
            className="inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline"
          >
            Ver transparência <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HOME_INDICATORS.map((ind) => {
            const row = byKey.get(ind.key);
            return (
              <li key={ind.key}>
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
      <section id="feed" className="container-page mt-14 scroll-mt-20" aria-labelledby="feed-title">
        <h2 id="feed-title" className="text-2xl font-semibold tracking-tight">
          O que está acontecendo
        </h2>
        <p className="mt-1 text-muted-foreground">
          Leis, projetos, votações, licitações, obras e respostas — em ordem cronológica.
        </p>
        <div className="mt-5">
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
