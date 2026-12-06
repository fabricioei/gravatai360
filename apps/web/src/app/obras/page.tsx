import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { formatBRL, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { AwaitingCollection, Pager } from "@/components/procurement";
import { listWorksContracts } from "@/lib/procurement";

export const metadata: Metadata = {
  title: "Obras públicas",
  description:
    "Contratos de obras e serviços de engenharia dos órgãos de Gravataí publicados no PNCP, com valor, prazo e fornecedor.",
};
export const dynamic = "force-dynamic";

export default async function WorksPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const page = Math.max(1, Math.min(1000, Number((await searchParams).pagina) || 1));
  const data = await listWorksContracts(page).catch(() => null);
  return (
    <>
      <PageHeader
        eyebrow="Cidade"
        title="Obras públicas"
        description="Contratos de obras e serviços de engenharia, conforme a categoria informada no PNCP. O mapa e a situação de cada obra entram quando houver fonte oficial com localização e andamento."
      />
      <div className="container-page py-10 sm:py-14">
        {!data || data.total === 0 ? (
          <AwaitingCollection
            what="contratos de obras"
            source="Portal Nacional de Contratações Públicas (PNCP)"
          />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={data.total === 1 ? "contrato" : "contratos"}
                    detail="de obras ou serviços de engenharia"
                  />
                  <p className="text-xs text-muted-foreground">
                    A categoria vem do campo &quot;categoria do processo&quot; publicado pelo órgão
                    no PNCP. Obras contratadas fora do PNCP não aparecem aqui.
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
                        <span className="tabular-nums text-sm font-medium">
                          {formatBRL(c.value)}
                        </span>
                      </div>
                      <p className="line-clamp-3 text-sm">{c.object}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.category ?? ""}
                        {c.supplier ? ` · ${c.supplier.name}` : ""}
                        {c.endsAt ? ` · prazo até ${formatDay(c.endsAt)}` : ""}
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
              <Pager
                page={page}
                pages={data.pages}
                href={(p) => (p > 1 ? `/obras?pagina=${p}` : "/obras")}
                noun="obras"
              />
            </ListLayout>
          </>
        )}
      </div>
    </>
  );
}
