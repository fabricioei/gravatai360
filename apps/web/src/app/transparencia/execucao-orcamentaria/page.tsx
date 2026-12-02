import type { Metadata } from "next";
import Link from "next/link";
import { pivotRreo } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { AwaitingCollection, OfficialDataNote } from "@/components/procurement";
import { getRreo, listRreoPeriods } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Execução orçamentária (RREO)",
  description:
    "Relatório Resumido da Execução Orçamentária de Gravataí, por bimestre, exatamente como entregue ao Tesouro Nacional (SICONFI).",
};
export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default async function RreoPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sp = await searchParams;
  const periods = await listRreoPeriods().catch(() => []);
  const wanted = /^(\d{4})-(\d)$/.exec(sp.periodo ?? "");
  const current =
    (wanted && periods.find((p) => p.exercicio === +wanted[1]! && p.periodo === +wanted[2]!)) ||
    periods[0];
  const doc = current ? await getRreo(current.exercicio, current.periodo, current.anexo) : null;
  const table = doc ? pivotRreo(doc.rows) : null;

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Execução orçamentária"
        description="O Relatório Resumido da Execução Orçamentária (RREO) que a Prefeitura entrega a cada dois meses ao Tesouro Nacional. Mostramos as linhas exatamente como publicadas, sem somar nem reclassificar."
      />
      <div className="container-page space-y-6 py-8">
        {!doc || !table || !current ? (
          <AwaitingCollection what="relatórios" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <form method="get" className="flex flex-wrap items-center gap-2">
              <label htmlFor="periodo" className="text-sm">
                Bimestre
              </label>
              <select
                id="periodo"
                name="periodo"
                defaultValue={`${current.exercicio}-${current.periodo}`}
                className="h-11 rounded-xl border border-border bg-surface px-3 text-sm"
              >
                {periods.map((p) => (
                  <option key={`${p.exercicio}-${p.periodo}`} value={`${p.exercicio}-${p.periodo}`}>
                    {p.periodo}º bimestre de {p.exercicio}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
              >
                Ver
              </button>
              <Link
                href={`/transparencia/execucao-orcamentaria/csv?periodo=${current.exercicio}-${current.periodo}`}
                className="text-sm underline"
                prefetch={false}
              >
                Baixar CSV
              </Link>
            </form>
            <div className="space-y-1">
              <h2 className="text-xl font-semibold">
                {doc.anexo}, {doc.periodo}º bimestre de {doc.exercicio}
              </h2>
              <p className="text-sm text-muted-foreground">
                Valores em reais. {table.rows.length} linhas, {table.columns.length} colunas. Campos
                vazios não foram informados na fonte.
              </p>
            </div>
            <div
              className="max-h-[70vh] overflow-auto rounded-2xl border border-border"
              role="region"
              aria-label={`Tabela do ${doc.anexo} com rolagem`}
              tabIndex={0}
            >
              <table className="w-full min-w-[720px] text-left text-sm">
                <caption className="sr-only">
                  {doc.anexo} do RREO de Gravataí, {doc.periodo}º bimestre de {doc.exercicio}
                </caption>
                <thead className="sticky top-0 bg-muted text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Conta
                    </th>
                    {table.columns.map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 text-right font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((r, i) => (
                    <tr
                      key={`${r.rotulo}${r.codConta}${r.conta}${i}`}
                      className="border-t border-border"
                    >
                      <th scope="row" className="px-3 py-2 font-normal">
                        {r.conta}
                        {r.rotulo && r.rotulo !== "Padrão" && (
                          <span className="block text-xs text-muted-foreground">{r.rotulo}</span>
                        )}
                      </th>
                      {r.values.map((v, j) => (
                        <td key={j} className="px-3 py-2 text-right tabular-nums">
                          {v === null ? "" : money.format(v)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-2">
              <SourceLink href={doc.url} label="Consulta original no SICONFI" />
              <OfficialDataNote source="SICONFI (Tesouro Nacional)" collectedAt={doc.collectedAt} />
              {doc.version > 1 && (
                <p className="text-xs text-muted-foreground">
                  Este relatório foi retificado na origem {doc.version - 1} vez(es) desde a primeira
                  coleta. Guardamos todas as versões.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
