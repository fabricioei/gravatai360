import type { Metadata } from "next";
import { RGF_PERSONNEL, personnelSummary } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { AwaitingCollection } from "@/components/procurement";
import { RgfSource, RreoPeriodForm, formatMoney, formatPercent } from "@/components/rreo";
import { RGF_ANEXO_PESSOAL, pickRgf } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Servidores",
  description:
    "Quanto a Prefeitura de Gravataí gasta com pessoal e os limites da Lei de Responsabilidade Fiscal, segundo o Relatório de Gestão Fiscal entregue ao Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

export default async function ServidoresPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sp = await searchParams;
  const { periods, doc } = await pickRgf(RGF_ANEXO_PESSOAL, sp.periodo);
  const s = doc ? personnelSummary(doc.rows) : null;
  const unit = doc?.periodicidade === "S" ? "semestre" : "quadrimestre";
  const total = (cod: string) => (s ? (s.get(cod)?.values[s.total] ?? null) : null);

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Servidores"
        description="Quanto a Prefeitura gasta com pessoal (ativos, aposentados e pensionistas) e como isso se compara aos limites da Lei de Responsabilidade Fiscal. Números do Relatório de Gestão Fiscal (RGF) entregue ao Tesouro Nacional, sem cálculos nossos."
      />
      <div className="container-page space-y-8 py-8">
        {!doc || !s ? (
          <AwaitingCollection what="relatórios de pessoal" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <RreoPeriodForm periods={periods} current={doc} unit={unit} />

            <section aria-labelledby="resumo" className="space-y-3">
              <h2 id="resumo" className="text-xl font-semibold">
                Últimos 12 meses até o {doc.periodo}º {unit} de {doc.exercicio}
              </h2>
              <dl className="grid divide-y divide-border rounded-xl border border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">Despesa bruta com pessoal</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">
                    {formatMoney(total(RGF_PERSONNEL.bruta))}
                  </dd>
                </div>
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">
                    Despesa líquida (a que conta para o limite)
                  </dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">
                    {formatMoney(total(RGF_PERSONNEL.liquida))}
                  </dd>
                </div>
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">
                    Ativos / aposentados e pensionistas
                  </dt>
                  <dd className="mt-1 text-sm tabular-nums">
                    {formatMoney(total(RGF_PERSONNEL.ativo))}
                    <br />
                    {formatMoney(total(RGF_PERSONNEL.inativos))}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Este painel mostra o gasto total, não dados de cada servidor. Algumas despesas (como
                aposentadorias pagas com recursos próprios da previdência) não contam para o limite,
                conforme o art. 19 da LRF; elas aparecem na tabela abaixo.
              </p>
            </section>

            {s.limits.length > 0 && (
              <section aria-labelledby="limites" className="space-y-3">
                <h2 id="limites" className="text-xl font-semibold">
                  Receita e limites
                </h2>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {s.limits.map(({ line, columns }, i) => (
                    <li
                      key={`${line.codConta}${line.conta}${i}`}
                      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                    >
                      <span className={line.group ? "font-medium" : "text-muted-foreground"}>
                        {line.conta}
                      </span>
                      <span className="shrink-0 tabular-nums sm:text-right">
                        {columns.map((c) => {
                          const name = s.columns[c]!;
                          const v = line.values[c];
                          const asPct = line.percent || name.includes("%");
                          return (
                            <span key={c} className="block">
                              {name !== "Valor" && (
                                <span className="text-xs text-muted-foreground">{name}: </span>
                              )}
                              {asPct ? formatPercent(v) : formatMoney(v)}
                            </span>
                          );
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="detalhe" className="space-y-3">
              <h2 id="detalhe" className="text-xl font-semibold">
                Composição da despesa (12 meses)
              </h2>
              <div
                className="overflow-x-auto rounded-xl border border-border"
                role="region"
                aria-label="Composição da despesa com pessoal com rolagem"
                tabIndex={0}
              >
                <table className="w-full min-w-[520px] text-left text-sm">
                  <caption className="sr-only">
                    Despesa com pessoal de Gravataí, últimos 12 meses até o {doc.periodo}º {unit} de{" "}
                    {doc.exercicio}
                  </caption>
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Conta
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {s.columns[s.total]}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.expense.map((l, i) => (
                      <tr key={`${l.codConta}${l.conta}${i}`} className="border-t border-border">
                        <th
                          scope="row"
                          className={
                            l.group
                              ? "px-3 py-2 font-semibold"
                              : "px-3 py-2 pl-7 font-normal text-muted-foreground"
                          }
                        >
                          {l.conta}
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(l.values[s.total])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Valores mês a mês ({s.monthColumns.length} colunas) estão no anexo completo abaixo.
              </p>
            </section>

            <RgfSource doc={doc} unit={unit} />
          </>
        )}
      </div>
    </>
  );
}
