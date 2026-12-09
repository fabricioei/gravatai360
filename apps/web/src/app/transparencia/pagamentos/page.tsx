import type { Metadata } from "next";
import Link from "next/link";
import { formatBRL } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, PageRow, ResultCount } from "@/components/page-layout";
import { AwaitingCollection, Pager } from "@/components/procurement";
import { formatDocument } from "@/lib/procurement";
import {
  ATENDE_TRANSPARENCY_URL,
  PAYMENTS_PAGE_SIZE,
  getPayments,
  listPaymentYears,
} from "@/lib/payments";

export const metadata: Metadata = {
  title: "Quem recebe da Prefeitura",
  description:
    "Quanto a Prefeitura de Gravataí empenhou e pagou a cada empresa no ano, por secretaria, segundo a API oficial de dados abertos do Portal da Transparência.",
};
export const dynamic = "force-dynamic";

type Search = { ano?: string; orgao?: string; q?: string; pagina?: string };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const years: number[] = await listPaymentYears().catch(() => []);
  const year = years.includes(Number(sp.ano)) ? Number(sp.ano) : years[0];
  const q = (sp.q ?? "").trim().slice(0, 100);
  const agency = (sp.orgao ?? "").trim().slice(0, 200) || undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const data = year ? await getPayments({ year, agency, q, page }).catch(() => null) : null;
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (year && year !== years[0]) u.set("ano", String(year));
    if (agency) u.set("orgao", agency);
    if (q) u.set("q", q);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/transparencia/pagamentos?${s}` : "/transparencia/pagamentos";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Quem recebe da Prefeitura"
        description="O que a Prefeitura comprometeu (empenhou) e efetivamente pagou a cada empresa no ano, somando todas as secretarias. É o dinheiro que saiu, não só o valor dos contratos."
      />
      <div className="container-page space-y-10 py-10 sm:space-y-14 sm:py-14">
        {!data || !year ? (
          <AwaitingCollection
            what="pagamentos por credor"
            source="API de dados abertos do Portal da Transparência (Atende.Net)"
          />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={data.total === 1 ? "credor" : "credores"}
                    detail={`${formatBRL(data.totals.paid)} pagos em ${year}${data.upTo ? `, até ${data.upTo}` : ""}`}
                  />
                  <dl className="grid gap-2 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Empenhado</dt>
                      <dd className="tabular-nums">{formatBRL(data.totals.committed)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Liquidado</dt>
                      <dd className="tabular-nums">{formatBRL(data.totals.liquidated)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Pago</dt>
                      <dd className="tabular-nums font-medium">{formatBRL(data.totals.paid)}</dd>
                    </div>
                  </dl>
                  <form
                    method="get"
                    className="panel flex flex-wrap items-center gap-2 p-3"
                    role="search"
                  >
                    <label htmlFor="q" className="sr-only">
                      Buscar empresa
                    </label>
                    <input
                      id="q"
                      name="q"
                      defaultValue={q}
                      placeholder="Nome da empresa"
                      className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm"
                    />
                    <label htmlFor="ano" className="sr-only">
                      Ano
                    </label>
                    <select id="ano" name="ano" defaultValue={year} className={select}>
                      {years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    <label htmlFor="orgao" className="sr-only">
                      Órgão
                    </label>
                    <select id="orgao" name="orgao" defaultValue={agency ?? ""} className={select}>
                      <option value="">Todas as secretarias</option>
                      {data.agencies.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
                    >
                      Filtrar
                    </button>
                  </form>
                  <p className="text-xs text-muted-foreground">
                    Empenhado é o valor reservado para a despesa (já descontadas as anulações);
                    liquidado é o que foi entregue e conferido; pago é o que saiu do caixa. Valores
                    acumulados no ano. Pagamentos a pessoas físicas aparecem somados, sem nomes.
                  </p>
                </>
              }
            >
              {data.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum credor encontrado.</p>
              ) : (
                <ol className="row-plain" start={(page - 1) * PAYMENTS_PAGE_SIZE + 1}>
                  {data.rows.map((r, i) => (
                    <li
                      key={r.supplierId ?? "pf"}
                      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4"
                    >
                      <span className="w-8 shrink-0 text-sm tabular-nums text-muted-foreground">
                        {(page - 1) * PAYMENTS_PAGE_SIZE + i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        {r.supplierId ? (
                          <Link
                            href={`/fornecedores/${r.supplierId}`}
                            className="font-medium underline-offset-2 hover:underline"
                          >
                            {r.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{r.name}</span>
                        )}
                        {r.document && (
                          <span className="block text-xs text-muted-foreground">
                            CNPJ {formatDocument(r.document)}
                          </span>
                        )}
                      </span>
                      <span className="text-sm tabular-nums sm:w-40 sm:text-right">
                        <span className="block font-medium">{formatBRL(r.paid)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatBRL(r.committed)} empenhados
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <Pager page={page} pages={data.pages} href={link} noun="credores" />
            </ListLayout>

            <PageRow label="Fonte">
              <p className="text-sm text-muted-foreground">
                API de dados abertos de contabilidade do{" "}
                <a href={ATENDE_TRANSPARENCY_URL} className="underline" rel="noopener">
                  Portal da Transparência da Prefeitura
                </a>{" "}
                (consulta de despesas por credor).
                {data.collectedAt &&
                  ` Última leitura em ${data.collectedAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`}
              </p>
            </PageRow>
          </>
        )}
      </div>
    </>
  );
}
