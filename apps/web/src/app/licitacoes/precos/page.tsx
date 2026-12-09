import type { Metadata } from "next";
import Link from "next/link";
import { MODALITY_LABEL, PRICE_RULES } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { AgencySelect, Pager } from "@/components/procurement";
import {
  AboveReferenceBadge,
  PriceExcessHighlight,
  PriceMethodology,
  PriceReferenceNote,
  formatUnitPrice,
} from "@/components/price-alerts";
import { listPriceAlerts, summarizePriceAlerts } from "@/lib/procurement";
import { withShare } from "@/lib/share-cards";
import { PageShare } from "@/components/page-share";

export const metadata: Metadata = withShare("precos", {
  title: "Preços acima da referência",
  description:
    "Itens das licitações de Gravataí com preço homologado acima da mediana de compras do mesmo item por outros órgãos do RS (LicitaCon, TCE-RS), com a base de comparação e a metodologia.",
});
export const dynamic = "force-dynamic";

type Search = { ano?: string; orgao?: string; pagina?: string };

export default async function PriceAlertsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const year = Number(sp.ano) || undefined;
  const agency = sp.orgao === "prefeitura" || sp.orgao === "camara" ? sp.orgao : undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const [data, summary] = await Promise.all([
    listPriceAlerts({ year, agency, page }).catch(() => null),
    summarizePriceAlerts({ year, agency }).catch(() => null),
  ]);
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (year) u.set("ano", String(year));
    if (agency) u.set("orgao", agency);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/licitacoes/precos?${s}` : "/licitacoes/precos";
  };
  const select = "h-11 rounded-xl border border-border bg-surface px-3 text-sm";

  return (
    <>
      <PageHeader
        eyebrow="Licitações"
        title="Preços acima da referência"
        description={`Itens comprados por Gravataí com preço unitário pelo menos ${PRICE_RULES.minAbovePct}% acima da mediana do mesmo item em compras de outros órgãos do RS. Cada item mostra a base de comparação e o link para conferir na fonte.`}
      >
        <PageShare
          path="/licitacoes/precos"
          title="Preços acima da referência"
          text="Itens comprados por Gravataí com preço acima da mediana de outros órgãos do RS, com a base de comparação de cada um (LicitaCon, TCE-RS):"
          imageBase="/imagem/precos"
        />
      </PageHeader>
      <div className="container-page space-y-10 py-10 sm:space-y-14 sm:py-14">
        {summary && <PriceExcessHighlight summary={summary} year={year} agency={agency} />}
        <p className="text-sm">
          <Link href="/licitacoes" className="underline">
            ← Todas as licitações
          </Link>
        </p>
        {!data || (data.total === 0 && !year && !agency) ? (
          <section className="max-w-2xl space-y-2 border-y border-foreground/15 py-8">
            <h2 className="section-title">Nenhum item acima da referência até agora</h2>
            <p className="text-muted-foreground">
              A comparação usa os itens das licitações e os arquivos consolidados do LicitaCon
              (TCE-RS). Quando a coleta ainda não rodou, ou nenhum item passa nos critérios abaixo,
              esta lista fica vazia. Preferimos não mostrar alerta sem base suficiente.
            </p>
          </section>
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={
                      data.total === 1 ? "item acima da referência" : "itens acima da referência"
                    }
                    detail="Do maior para o menor percentual."
                  />
                  <form id="itens" method="get" className="flex scroll-mt-24 flex-wrap gap-2">
                    <label htmlFor="ano" className="sr-only">
                      Ano da licitação
                    </label>
                    <select id="ano" name="ano" defaultValue={year ?? ""} className={select}>
                      <option value="">Todos os anos</option>
                      {data.years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    <AgencySelect value={agency} className={select} />
                    <button
                      type="submit"
                      className="h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
                    >
                      Filtrar
                    </button>
                  </form>
                </>
              }
            >
              <ul className="border-t border-foreground/15">
                {data.rows.map((r) => {
                  const ref = r.priceReference;
                  const p = r.procurement;
                  return (
                    <li
                      key={r.id}
                      className="border-b border-border border-l-2 border-l-danger py-5 pl-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="max-w-2xl font-medium">{r.description}</p>
                        <AboveReferenceBadge pct={r.pricePct} />
                      </div>
                      <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">Preço pago em Gravataí</dt>
                          <dd className="tabular-nums font-medium text-danger">
                            {r.awardedUnit !== null ? formatUnitPrice(r.awardedUnit) : "—"}
                            {r.unit ? ` / ${r.unit}` : ""}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Referência (mediana no RS)
                          </dt>
                          <dd className="tabular-nums">
                            {ref ? formatUnitPrice(ref.median) : "—"}
                            {r.unit ? ` / ${r.unit}` : ""}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Base de comparação</dt>
                          <dd>
                            {ref ? `${ref.sampleCount} compras de ${ref.agencyCount} órgãos` : "—"}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 text-sm">
                        <Link href={`/licitacoes/${p.id}#item-${r.id}`} className="underline">
                          {MODALITY_LABEL[p.modality] ?? "Licitação"}
                          {p.processNumber ? ` · processo ${p.processNumber}` : ""}
                        </Link>
                        <span className="text-muted-foreground">
                          {" "}
                          · {p.agency ?? "Órgão não informado"}
                          {r.quantity !== null
                            ? ` · ${r.quantity.toLocaleString("pt-BR")} ${r.unit ?? "un."}`
                            : ""}
                        </span>
                      </p>
                      {ref && (
                        <div className="mt-2">
                          <PriceReferenceNote
                            sourceYears={ref.sourceYears}
                            computedAt={ref.computedAt}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {data.rows.length === 0 && (
                <p className="text-muted-foreground">Nenhum item com esses filtros.</p>
              )}
              <Pager page={page} pages={data.pages} href={link} noun="itens" />
            </ListLayout>
          </>
        )}
        <PriceMethodology />
      </div>
    </>
  );
}
