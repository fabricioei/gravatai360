import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { formatBRL, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { AgencySelect, AwaitingCollection, Pager, SinceNote } from "@/components/procurement";
import { listContracts, parseDay } from "@/lib/procurement";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("contratos", {
  title: "Contratos",
  description:
    "Contratos e empenhos com força de contrato dos órgãos de Gravataí publicados no PNCP e no LicitaCon (TCE-RS): fornecedor, valor e vigência.",
});
export const dynamic = "force-dynamic";

type Search = {
  q?: string;
  ano?: string;
  vigentes?: string;
  orgao?: string;
  desde?: string;
  pagina?: string;
};

export default async function ContractsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const year = Number(sp.ano) || undefined;
  const active = sp.vigentes === "1";
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const agency = sp.orgao === "prefeitura" || sp.orgao === "camara" ? sp.orgao : undefined;
  const since = parseDay(sp.desde);
  const data = await listContracts({ q, year, active, agency, since, page }).catch(() => null);
  const hasFilters = Boolean(q || year || active || agency || since);
  const link = (p: number, keepSince = true) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (year) u.set("ano", String(year));
    if (active) u.set("vigentes", "1");
    if (agency) u.set("orgao", agency);
    if (since && keepSince) u.set("desde", since);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/contratos?${s}` : "/contratos";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Contratos"
        description="Quem foi contratado, para quê, por quanto e até quando, conforme publicado no PNCP e no LicitaCon do TCE-RS. Cada contrato leva à licitação de origem e ao fornecedor."
      />
      <div className="container-page space-y-10 py-10 sm:space-y-14 sm:py-14">
        {!data || (data.total === 0 && !hasFilters) ? (
          <AwaitingCollection what="contratos" source="PNCP e LicitaCon (TCE-RS)" />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={data.total === 1 ? "contrato" : "contratos"}
                    detail={data.totalValue ? `${formatBRL(data.totalValue)} no total` : undefined}
                  />
                  <form
                    method="get"
                    className="panel flex flex-wrap items-center gap-2 p-3"
                    role="search"
                  >
                    <label htmlFor="q" className="sr-only">
                      Buscar contrato
                    </label>
                    <input
                      id="q"
                      name="q"
                      defaultValue={q}
                      placeholder="Objeto, número, órgão ou fornecedor"
                      className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm sm:max-w-sm"
                    />
                    <label htmlFor="ano" className="sr-only">
                      Ano de assinatura
                    </label>
                    <select id="ano" name="ano" defaultValue={year ?? ""} className={select}>
                      <option value="">Todos os anos</option>
                      {data.years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    <AgencySelect value={agency} className={select} />
                    {since && <input type="hidden" name="desde" value={since} />}
                    <label className="flex h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="vigentes"
                        value="1"
                        defaultChecked={active}
                        className="size-4"
                      />
                      Só vigentes
                    </label>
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
                {data.rows.map((c) => (
                  <li key={c.id}>
                    <Card className="space-y-2 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/contratos/${c.id}`}
                          className="font-semibold underline-offset-2 hover:underline"
                        >
                          Contrato {c.number}
                        </Link>
                        <span className="tabular-nums text-sm font-medium">
                          {formatBRL(c.value)}
                        </span>
                      </div>
                      <p className="line-clamp-3 text-sm">{c.object}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.supplier ? (
                          <Link href={`/fornecedores/${c.supplier.id}`} className="underline">
                            {c.supplier.name}
                          </Link>
                        ) : (
                          "Fornecedor não informado"
                        )}
                        {c.agency ? ` · ${c.agency}` : ""}
                        {c.signedAt ? ` · assinado em ${formatDay(c.signedAt)}` : ""}
                        {c.endsAt ? ` · vigente até ${formatDay(c.endsAt)}` : ""}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
              {data.rows.length === 0 && (
                <p className="text-muted-foreground">
                  Nenhum contrato encontrado com esses filtros.
                </p>
              )}
              <Pager page={page} pages={data.pages} href={link} noun="contratos" />
            </ListLayout>
          </>
        )}
      </div>
    </>
  );
}
