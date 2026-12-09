import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@g360/ui";
import { formatBRL, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { Pager } from "@/components/procurement";
import { formatDocument, getSupplier, listContracts } from "@/lib/procurement";
import { getSupplierPayments } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const s = await getSupplier(id).catch(() => null);
  return s
    ? { title: s.name, description: `Contratos de ${s.name} com órgãos de Gravataí.` }
    : { title: "Fornecedor não encontrado" };
}

export default async function SupplierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string }>;
}) {
  const { id } = await params;
  const page = Math.max(1, Math.min(1000, Number((await searchParams).pagina) || 1));
  const s = await getSupplier(id);
  if (!s) notFound();
  const [data, payments] = await Promise.all([
    listContracts({ supplierId: id, page }),
    getSupplierPayments(id).catch(() => []),
  ]);
  const isPerson = s.document.includes("*");

  return (
    <>
      <PageHeader
        eyebrow="Fornecedor"
        title={s.name}
        description={`${isPerson ? "Pessoa física (CPF parcialmente oculto)" : `CNPJ ${formatDocument(s.document)}`} · ${s.contracts === 0 ? "sem contrato no PNCP ou no LicitaCon" : `${s.contracts} ${s.contracts === 1 ? "contrato" : "contratos"} · ${formatBRL(s.totalValue)} no total`}`}
      />
      <div className="container-page py-10 sm:py-14">
        <ListLayout
          aside={
            <>
              <ResultCount
                value={s.contracts}
                noun={s.contracts === 1 ? "contrato" : "contratos"}
                detail={`${formatBRL(s.totalValue)} no total`}
              />
              <p className="text-xs text-muted-foreground">
                Os valores somam os contratos publicados no PNCP e no LicitaCon (TCE-RS) pelos
                órgãos de Gravataí. Não incluem pagamentos nem contratos publicados só em outros
                sistemas.
              </p>
            </>
          }
        >
          {payments.length > 0 && (
            <section aria-labelledby="recebido" className="space-y-3">
              <h2 id="recebido" className="text-lg font-semibold">
                Recebido da Prefeitura
              </h2>
              <div className="data-plain" role="region" aria-label="Valores por ano" tabIndex={0}>
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="data-head">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Ano
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Empenhado
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Liquidado
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Pago
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.year} className="border-t border-border">
                        <th scope="row" className="px-3 py-2 font-normal">
                          <Link
                            href={`/transparencia/pagamentos?ano=${p.year}&q=${encodeURIComponent(s.name.slice(0, 100))}`}
                            className="underline-offset-2 hover:underline"
                          >
                            {p.year}
                          </Link>
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatBRL(p.committed)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatBRL(p.liquidated)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium">
                          {formatBRL(p.paid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Valores acumulados no ano, de todas as secretarias, na API de dados abertos do
                Portal da Transparência da Prefeitura (Atende.Net).
              </p>
            </section>
          )}
          <ul className="record-plain">
            {data.rows.map((c) => (
              <li key={c.id}>
                <Card className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/contratos/${c.id}`}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      Contrato {c.number}
                    </Link>
                    <span className="tabular-nums text-sm font-medium">{formatBRL(c.value)}</span>
                  </div>
                  <p className="line-clamp-2 text-sm">{c.object}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.agency ?? ""}
                    {c.signedAt ? ` · assinado em ${formatDay(c.signedAt)}` : ""}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
          <Pager
            page={page}
            pages={data.pages}
            href={(p) => `/fornecedores/${id}${p > 1 ? `?pagina=${p}` : ""}`}
            noun="contratos"
          />
        </ListLayout>
      </div>
    </>
  );
}
