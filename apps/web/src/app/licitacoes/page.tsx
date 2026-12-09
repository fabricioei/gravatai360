import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { MODALITY_LABEL, formatBRL, formatDate, procurementFlags } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import {
  AgencySelect,
  AttentionFlags,
  AwaitingCollection,
  Pager,
  SinceNote,
} from "@/components/procurement";
import { PriceAlertBanner } from "@/components/price-alerts";
import { countPriceAlerts, listProcurements, parseDay } from "@/lib/procurement";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("licitacoes", {
  title: "Licitações",
  description:
    "Licitações, dispensas e inexigibilidades de Gravataí publicadas no Portal Nacional de Contratações Públicas (PNCP) e no LicitaCon do TCE-RS.",
});
export const dynamic = "force-dynamic";

type Search = {
  q?: string;
  modalidade?: string;
  ano?: string;
  orgao?: string;
  desde?: string;
  pagina?: string;
};

export default async function ProcurementsPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const modality = sp.modalidade && sp.modalidade in MODALITY_LABEL ? sp.modalidade : undefined;
  const year = Number(sp.ano) || undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const agency = sp.orgao === "prefeitura" || sp.orgao === "camara" ? sp.orgao : undefined;
  const since = parseDay(sp.desde);
  const [data, priceAlerts] = await Promise.all([
    listProcurements({ q, modality, year, agency, since, page }).catch(() => null),
    countPriceAlerts().catch(() => 0),
  ]);
  const hasFilters = Boolean(q || modality || year || agency || since);
  const link = (p: number, keepSince = true) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (modality) u.set("modalidade", modality);
    if (year) u.set("ano", String(year));
    if (agency) u.set("orgao", agency);
    if (since && keepSince) u.set("desde", since);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/licitacoes?${s}` : "/licitacoes";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Licitações"
        description="Compras e contratações da Prefeitura e de outros órgãos sediados em Gravataí, como publicadas no PNCP e no LicitaCon (TCE-RS): o que foi comprado, por qual modalidade, valores estimado e homologado e o link para o processo."
      />
      <div className="container-page space-y-10 py-10 sm:space-y-14 sm:py-14">
        <PriceAlertBanner count={priceAlerts} />
        {!data || (data.total === 0 && !hasFilters) ? (
          <AwaitingCollection what="licitações" source="PNCP e LicitaCon (TCE-RS)" />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={data.total === 1 ? "contratação" : "contratações"}
                    detail={
                      [
                        data.totals?.estimated
                          ? `${formatBRL(data.totals.estimated)} estimados`
                          : "",
                        data.totals?.awarded ? `${formatBRL(data.totals.awarded)} homologados` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ") || undefined
                    }
                  />
                  <form method="get" className="panel flex flex-wrap gap-2 p-3" role="search">
                    <label htmlFor="q" className="sr-only">
                      Buscar licitação
                    </label>
                    <input
                      id="q"
                      name="q"
                      defaultValue={q}
                      placeholder="Objeto, processo ou órgão"
                      className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm sm:max-w-sm"
                    />
                    <label htmlFor="modalidade" className="sr-only">
                      Modalidade
                    </label>
                    <select
                      id="modalidade"
                      name="modalidade"
                      defaultValue={modality ?? ""}
                      className={select}
                    >
                      <option value="">Todas as modalidades</option>
                      {data.modalities.map((k) => (
                        <option key={k} value={k}>
                          {MODALITY_LABEL[k] ?? k}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="ano" className="sr-only">
                      Ano de publicação
                    </label>
                    <select id="ano" name="ano" defaultValue={year ?? ""} className={select}>
                      <option value="">Todos os anos</option>
                      {data.years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    <AgencySelect value={agency} className={select} />
                    {since && <input type="hidden" name="desde" value={since} />}
                    <button
                      type="submit"
                      className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
                    >
                      Filtrar
                    </button>
                  </form>
                  {since && <SinceNote since={since} clearHref={link(1, false)} />}
                </>
              }
            >
              <ul className="record-plain">
                {data.rows.map((p) => (
                  <li key={p.id}>
                    <Link href={`/licitacoes/${p.id}`} className="group block">
                      <Card className="space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            {MODALITY_LABEL[p.modality]}
                            {p.processNumber ? ` · processo ${p.processNumber}` : ""}
                          </span>
                          <span className="tabular-nums text-sm font-medium">
                            {p.awardedValue !== null
                              ? formatBRL(p.awardedValue)
                              : p.estimatedValue !== null
                                ? `${formatBRL(p.estimatedValue)} estimados`
                                : "Valor não informado"}
                          </span>
                        </div>
                        <p className="line-clamp-3 text-sm">{p.object}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>
                            {p.agency ?? "Órgão não informado"}
                            {p.publishedAt ? ` · publicada em ${formatDate(p.publishedAt)}` : ""}
                            {p.status ? ` · ${p.status}` : ""}
                          </span>
                          <AttentionFlags flags={procurementFlags(p)} />
                        </div>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
              {data.rows.length === 0 && (
                <p className="text-muted-foreground">
                  Nenhuma contratação encontrada com esses filtros.
                </p>
              )}
              <Pager page={page} pages={data.pages} href={link} noun="licitações" />
            </ListLayout>
          </>
        )}
      </div>
    </>
  );
}
