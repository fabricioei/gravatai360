import { feedFilterSchema, revenueLines } from "@g360/shared";
import { HomeDoors, HomeHero, type HeroReport, type HeroRevenue } from "@/components/home/hero";
import { HomeSection, RevenueBars, UpdatesTimeline } from "@/components/home/sections";
import { IndicatorCard } from "@/components/indicator-card";
import { FeedList } from "@/components/feed";
import { FeedFilters } from "@/components/feed-filters";
import { RREO_ANEXO_RECEITAS, getRreo, pickRreo } from "@/lib/budget";
import { getFeed, getHomeIndicators } from "@/lib/data";
import { HOME_INDICATORS } from "@/lib/site";
import { listUpdates } from "@/lib/updates";
import { listOpinions } from "@/lib/comments";
import { getLatestVote } from "@/lib/legislative";
import { listReports } from "@/lib/reports";
import { VoicesPreview } from "@/components/home/voices";
import { PayrollTeaser } from "@/components/payroll";
import { getPayrollOverview, periodLabel } from "@/lib/payroll";
import { payReference } from "@g360/shared";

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

  const [indicators, feed, rreo, voices, vote, reports, payroll] = await Promise.all([
    getHomeIndicators(HOME_INDICATORS.map((i) => i.key)).catch(() => []),
    getFeed({ ...filter, take: 20 }).catch(() => []),
    pickRreo(RREO_ANEXO_RECEITAS).catch(() => ({ periods: [], doc: null })),
    listOpinions({ take: 3 }).catch(() => ({ rows: [], total: 0, pages: 1 })),
    getLatestVote().catch(() => null),
    listReports({ order: "apoios", page: 1 }).catch(() => ({ rows: [], total: 0, pages: 1 })),
    getPayrollOverview().catch(() => null),
  ]);
  const top = reports.rows[0];
  const report: HeroReport | null = top
    ? {
        id: top.protocol ?? top.id,
        title: top.title,
        category: top.category,
        locationHint: top.locationHint,
        supports: top._count.supports,
      }
    : null;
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

  const payrollMonthly = payroll?.monthlyTotal ?? payroll?.prefeitura?.cost.monthlyAverage ?? null;
  const heroPayroll =
    payrollMonthly !== null && payroll?.prefeitura
      ? {
          monthly: payrollMonthly,
          label: `${payroll.samePeriod ? "Prefeitura + Câmara" : "Prefeitura"} · ${periodLabel(payroll.prefeitura.cost)}`,
        }
      : null;

  // Sem itens no feed editorial, a linha do tempo usa a central de atualizações (registros oficiais).
  const updates =
    feed.length === 0 && !filtering ? await listUpdates(undefined, 6).catch(() => []) : [];

  return (
    // data-page-wide: a inicial (e o cabeçalho/rodapé dela) usa a largura da tela, sem faixas vazias.
    <div data-page-wide>
      <HomeHero revenue={hero} vote={vote} report={report} payroll={heroPayroll} />
      <HomeDoors />

      <HomeSection
        id="indicadores"
        index="01"
        label="Dinheiro público"
        title="De onde vem o dinheiro"
        description="As principais fontes de dinheiro da Prefeitura neste ano. A linha clara é o que estava previsto; a barra cheia, o que já entrou."
        action={{ href: "/transparencia", label: "Ver o dinheiro público" }}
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
          <ul className="mt-6 grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-16">
            {ready.map((ind) => {
              const row = byKey.get(ind.key)!;
              return (
                <li key={ind.key} className="border-b border-border">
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
              ? "1 número ainda não foi conferido na fonte oficial e por isso não aparece."
              : `${pending} números ainda não foram conferidos na fonte oficial e por isso não aparecem.`}
          </p>
        )}
      </HomeSection>

      <HomeSection
        id="folha"
        label="Folha de pagamento"
        title="Quanto custa a máquina pública"
        description="O gasto mensal da Prefeitura e da Câmara com pessoal e quanto a lei fixa para cada cargo, do prefeito ao professor."
        action={{ href: "/folha", label: "Ver a comparação completa" }}
      >
        <PayrollTeaser
          monthly={payroll?.monthlyTotal ?? payroll?.prefeitura?.cost.monthlyAverage ?? null}
          label={
            payroll?.prefeitura
              ? `${payroll.samePeriod ? "Prefeitura + Câmara" : "Prefeitura"} · ${periodLabel(payroll.prefeitura.cost)}`
              : null
          }
          roles={["prefeito", "vereador", "cc", "professor"].map((id) => payReference(id)!)}
          base={payReference("professor")!}
        />
      </HomeSection>

      <div id="feed" className="scroll-mt-20">
        <HomeSection
          id="feed-title"
          index="02"
          label="Linha do tempo"
          title="O que está acontecendo"
          description="Leis, projetos, votações, compras, obras e respostas, do mais novo para o mais antigo."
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

      <HomeSection
        id="vozes"
        index="03"
        label="Sua voz"
        title="O que os moradores dizem"
        description="Opiniões de quem vive a cidade, revisadas antes de aparecer. Só o primeiro nome é mostrado."
        action={{ href: "/participacao", label: "Dar minha opinião" }}
      >
        <VoicesPreview rows={voices.rows} total={voices.total} />
      </HomeSection>
    </div>
  );
}
