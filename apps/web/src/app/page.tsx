import { feedFilterSchema, revenueLines } from "@g360/shared";
import { HomeHero, type HeroRevenue } from "@/components/home/hero";
import { HomeIndex, HomeSection, RevenueBars, UpdatesTimeline } from "@/components/home/sections";
import { IndicatorCard } from "@/components/indicator-card";
import { FeedList } from "@/components/feed";
import { FeedFilters } from "@/components/feed-filters";
import { RREO_ANEXO_RECEITAS, getRreo, pickRreo } from "@/lib/budget";
import { getFeed, getHomeIndicators } from "@/lib/data";
import { HOME_INDICATORS } from "@/lib/site";
import { listUpdates } from "@/lib/updates";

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

  const filtering = Object.values(filter).some(Boolean);

  const [indicators, feed, rreo] = await Promise.all([
    getHomeIndicators(HOME_INDICATORS.map((i) => i.key)).catch(() => []),
    getFeed({ ...filter, take: 20 }).catch(() => []),
    pickRreo(RREO_ANEXO_RECEITAS).catch(() => ({ periods: [], doc: null })),
  ]);
  const byKey = new Map(indicators.map((i) => [i.key, i]));
  const ready = HOME_INDICATORS.filter((i) => byKey.has(i.key));
  const pending = HOME_INDICATORS.length - ready.length;

  // Receita: o relatório bimestral mais recente e o mesmo bimestre do ano anterior.
  const doc = rreo.doc;
  const revenue = doc ? revenueLines(doc.rows) : null;
  const previous = doc
    ? await getRreo(doc.exercicio - 1, doc.periodo, RREO_ANEXO_RECEITAS).catch(() => null)
    : null;
  const hero: HeroRevenue | null =
    doc && revenue?.total
      ? {
          exercicio: doc.exercicio,
          periodo: doc.periodo,
          previsto: revenue.total.previsto,
          arrecadado: revenue.total.arrecadado,
          percentual: revenue.total.percentual,
          anterior: previous ? (revenueLines(previous.rows).total?.arrecadado ?? null) : null,
        }
      : null;

  // Sem itens no feed editorial, a linha do tempo usa a central de atualizações (registros oficiais).
  const updates =
    feed.length === 0 && !filtering ? await listUpdates(undefined, 6).catch(() => []) : [];

  return (
    <>
      <HomeHero revenue={hero} />
      <HomeIndex />

      <HomeSection
        id="indicadores"
        index="01"
        label="Dinheiro público"
        title="De onde vem o dinheiro"
        description="Os maiores grupos de receita do ano, como aparecem no relatório bimestral entregue ao Tesouro Nacional. A trilha clara é o previsto; a barra, o que já entrou."
        action={{ href: "/transparencia", label: "Ver transparência" }}
      >
        {revenue && revenue.lines.length > 0 ? (
          <RevenueBars lines={revenue.lines} />
        ) : (
          <p className="max-w-xl text-pretty leading-relaxed text-muted-foreground">
            Ainda não há relatório de receita coletado. Preferimos deixar este espaço vazio a
            mostrar números sem conferência.
          </p>
        )}
        {ready.length > 0 && (
          <ul className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
            {ready.map((ind) => {
              const row = byKey.get(ind.key)!;
              return (
                <li key={ind.key} className="bg-surface">
                  <IndicatorCard
                    label={ind.label}
                    data={{ ...row, value: row.value.toString(), label: ind.label }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {pending > 0 && (
          <p className="label-mono mt-6 text-muted-foreground">
            {pending === 1
              ? "1 indicador aguarda integração validada."
              : `${pending} indicadores aguardam integração validada.`}
          </p>
        )}
      </HomeSection>

      <div id="feed" className="scroll-mt-20">
        <HomeSection
          id="feed-title"
          index="02"
          label="Linha do tempo"
          title="O que está acontecendo"
          description="Leis, projetos, votações, licitações, obras e respostas, em ordem cronológica."
          action={{ href: "/noticias", label: "Ver todas as atualizações" }}
        >
          {feed.length > 0 || filtering ? (
            <>
              <FeedFilters
                current={{
                  tipo: str("tipo"),
                  assunto: str("assunto"),
                  de: str("de"),
                  ate: str("ate"),
                }}
              />
              <div className="mt-6">
                <FeedList items={feed} />
              </div>
            </>
          ) : updates.length > 0 ? (
            <UpdatesTimeline items={updates} />
          ) : (
            <FeedList items={[]} />
          )}
        </HomeSection>
      </div>
    </>
  );
}
