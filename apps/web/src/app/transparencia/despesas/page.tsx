import type { Metadata } from "next";
import { expenseByFunction } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { AwaitingCollection } from "@/components/procurement";
import { RreoPeriodForm, RreoSource, formatMoney } from "@/components/rreo";
import { RREO_ANEXO_FUNCOES, pickRreo } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Gastos públicos",
  description:
    "Orçamento e execução de Gravataí por área de governo (saúde, educação, administração…) e subárea, segundo o relatório bimestral entregue ao Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

export default async function DespesasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sp = await searchParams;
  const { periods, doc } = await pickRreo(RREO_ANEXO_FUNCOES, sp.periodo);
  const data = doc ? expenseByFunction(doc.rows) : null;
  const main = data ? data.columns[data.mainColumn]! : "";
  const max = data ? Math.max(0, ...data.functions.map((f) => f.values[data.mainColumn] ?? 0)) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Gastos públicos"
        description="Em que áreas a Prefeitura gasta, segundo o relatório bimestral (RREO, Anexo 02) entregue ao Tesouro Nacional. As áreas seguem a classificação por função de governo usada em todo o país."
      />
      <div className="container-page space-y-8 py-8">
        {!doc || !data || data.functions.length === 0 ? (
          <AwaitingCollection what="relatórios de despesa" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <RreoPeriodForm periods={periods} current={doc} />

            <section aria-labelledby="areas" className="space-y-3">
              <div>
                <h2 id="areas" className="text-xl font-semibold">
                  Por área, até o {doc.periodo}º bimestre de {doc.exercicio}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ordenado por “{main}”.{" "}
                  {data.total && (
                    <>
                      {data.total.conta}: {formatMoney(data.total.values[data.mainColumn])}.
                    </>
                  )}
                </p>
              </div>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {data.functions.map((f) => {
                  const v = f.values[data.mainColumn] ?? null;
                  const width = v && max > 0 ? Math.max(1, (v / max) * 100) : 0;
                  return (
                    <li key={f.conta}>
                      <details className="group">
                        <summary className="flex min-h-11 cursor-pointer list-none flex-col gap-2 px-4 py-3 hover:bg-muted sm:flex-row sm:items-center sm:gap-4 [&::-webkit-details-marker]:hidden">
                          <span className="font-medium sm:w-56 sm:shrink-0">{f.conta}</span>
                          <span
                            className="hidden h-2 flex-1 rounded-full bg-muted sm:block"
                            aria-hidden="true"
                          >
                            <span
                              className="block h-2 rounded-full bg-accent"
                              style={{ width: `${width}%` }}
                            />
                          </span>
                          <span className="tabular-nums sm:w-44 sm:text-right">
                            {formatMoney(v)}
                          </span>
                        </summary>
                        <div className="px-4 pb-4">
                          <div
                            className="overflow-x-auto rounded-lg border border-border"
                            role="region"
                            aria-label={`Detalhes de ${f.conta} com rolagem`}
                            tabIndex={0}
                          >
                            <table className="w-full min-w-[560px] text-left text-sm">
                              <caption className="sr-only">
                                {f.conta}: todas as colunas do relatório, por subárea
                              </caption>
                              <thead className="bg-muted text-muted-foreground">
                                <tr>
                                  <th scope="col" className="px-3 py-2 font-medium">
                                    Subárea
                                  </th>
                                  {data.columns.map((c) => (
                                    <th
                                      key={c}
                                      scope="col"
                                      className="px-3 py-2 text-right font-medium"
                                    >
                                      {c}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="border-t border-border font-semibold">
                                  <th scope="row" className="px-3 py-2">
                                    {f.conta} (total da área)
                                  </th>
                                  {f.values.map((x, j) => (
                                    <td key={j} className="px-3 py-2 text-right tabular-nums">
                                      {formatMoney(x)}
                                    </td>
                                  ))}
                                </tr>
                                {f.subfunctions.map((s, i) => (
                                  <tr key={`${s.conta}${i}`} className="border-t border-border">
                                    <th scope="row" className="px-3 py-2 font-normal">
                                      {s.conta}
                                    </th>
                                    {s.values.map((x, j) => (
                                      <td key={j} className="px-3 py-2 text-right tabular-nums">
                                        {formatMoney(x)}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted-foreground">
                Toque numa área para ver as subáreas e todas as colunas publicadas. Dotação é o
                valor autorizado no orçamento; empenhado é o compromisso assumido; liquidado é o
                serviço ou produto já entregue e conferido. “Administração Geral” e “Demais
                Subfunções” aparecem com o código da área (ex.: FU10) exatamente como na fonte.
              </p>
            </section>

            <RreoSource doc={doc} anexoCode="02" />
          </>
        )}
      </div>
    </>
  );
}
