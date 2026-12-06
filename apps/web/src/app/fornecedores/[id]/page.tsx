import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@g360/ui";
import { formatBRL, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { Pager } from "@/components/procurement";
import { formatDocument, getSupplier, listContracts } from "@/lib/procurement";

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
  const data = await listContracts({ supplierId: id, page });
  const isPerson = s.document.includes("*");

  return (
    <>
      <PageHeader
        eyebrow="Fornecedor"
        title={s.name}
        description={`${isPerson ? "Pessoa física (CPF parcialmente oculto)" : `CNPJ ${formatDocument(s.document)}`} · ${s.contracts} ${s.contracts === 1 ? "contrato" : "contratos"} · ${formatBRL(s.totalValue)} no total`}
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
