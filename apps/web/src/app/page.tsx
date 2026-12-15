import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { shareMetadata } from "@/lib/share-cards";
import { feedFilterSchema, revenueLines } from "@g360/shared";
import {
  HomeDoors,
  HomeHero,
  type HeroPrice,
  type HeroReport,
  type HeroRevenue,
} from "@/components/home/hero";
import { listPriceAlerts } from "@/lib/procurement";
import { HomeFigures, HomeSection, RevenueBars, UpdatesTimeline } from "@/components/home/sections";
import { FeedList } from "@/components/feed";
import { FeedFilters } from "@/components/feed-filters";
import { RREO_ANEXO_RECEITAS, getHomeFigures, getRreo, pickRreo } from "@/lib/budget";
import { getFeed } from "@/lib/data";
import { listUpdates } from "@/lib/updates";
import { listOpinions } from "@/lib/comments";
import { getLatestVote } from "@/lib/legislative";
import { listReports, reportStats } from "@/lib/reports";
import { HomeNeighborhood } from "@/components/home/neighborhood";
import { VoicesPreview } from "@/components/home/voices";
import { PayrollTeaser } from "@/components/payroll";
import { getPayrollOverview, periodLabel } from "@/lib/payroll";
import { payReference } from "@g360/shared";

// Só a página inicial declara canonical "/" (filtros da linha do tempo não viram páginas separadas).
// No layout, isso fazia todas as páginas apontarem para a inicial.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  ...shareMetadata({
    title: `${SITE.name} — ${SITE.slogan}`,
    description: SITE.description,
    path: "/",
    image: "/compartilhar/gravatai360.jpg",
  }),
};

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

  const [figures, feed, rreo, voices, vote, reports, payroll, prices, bairro] = await Promise.all([
    getHomeFigures().catch(() => []),
    getFeed({ ...filter, take: 20 }).catch(() => []),
    pickRreo(RREO_ANEXO_RECEITAS).catch(() => ({ periods: [], doc: null })),
    listOpinions({ take: 3 }).catch(() => ({ rows: [], total: 0, pages: 1 })),
    getLatestVote().catch(() => null),
    listReports({ order: "apoios", page: 1, pageSize: 3, supported: true }).catch(() => ({
      rows: [],
      total: 0,
      pages: 1,
    })),
    getPayrollOverview().catch(() => null),
    listPriceAlerts({ page: 1 }).catch(() => null),
    reportStats({}).catch(() => null),
  ]);
  const topPrice = prices?.rows[0];
  const price: HeroPrice | null =
    topPrice?.awardedUnit && topPrice.priceReference && topPrice.pricePct !== null
      ? {
          procurementId: topPrice.procurement.id,
          description: topPrice.description,
          pricePct: topPrice.pricePct,
          paid: topPrice.awardedUnit,
          median: topPrice.priceReference.median,
          unit: topPrice.unit,
          total: prices?.total ?? 0,
        }
      : null;
  // Os problemas mais apoiados vão para a seção do bairro (segundo pilar da inicial).
  const topReports: HeroReport[] = reports.rows.map((r) => ({
    id: r.protocol ?? r.id,
    title: r.title,
    category: r.category,
    locationHint: r.locationHint,
    supports: r._count.supports,
  }));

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
          label: `${payroll.samePeriod ? "Prefeitura + Câmara" : "Prefeitura"}, ${periodLabel(payroll.prefeitura.cost)}`,
        }
      : null;

  // Sem itens no feed editorial, a linha do tempo usa a central de atualizações (registros oficiais).
  const updates =
    feed.length === 0 && !filtering ? await listUpdates(undefined, 6).catch(() => []) : [];

  return (
    // data-page-wide: a inicial (e o cabeçalho/rodapé dela) usa a largura da tela, sem faixas vazias.
    <div data-page-wide>
      <HomeHero revenue={hero} vote={vote} report={null} payroll={heroPayroll} price={price} />
      <HomeDoors />

      <HomeSection
        id="indicadores"
        index="01"
        label="Dinheiro público"
        title="De onde vem e para onde vai o dinheiro"
        description="As principais fontes de dinheiro da Prefeitura neste ano (a linha clara é o previsto; a barra cheia, o que já entrou). Logo abaixo, quanto já foi gasto, a dívida e os impostos da cidade, cada número com o relatório oficial."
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
        <HomeFigures figures={figures} />
      </HomeSection>

      <HomeNeighborhood stats={bairro} reports={topReports} />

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
              ? `${payroll.samePeriod ? "Prefeitura + Câmara" : "Prefeitura"}, ${periodLabel(payroll.prefeitura.cost)}`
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

      {/* Mural vazio fica fora da inicial: "ainda em branco" passava a impressão de site parado. */}
      {voices.rows.length > 0 && (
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
      )}
    </div>
  );
}
