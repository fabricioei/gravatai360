import type { Metadata } from "next";
import { RGF_DEBT, debtSummary } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { AwaitingCollection } from "@/components/procurement";
import { RgfSource, RreoPeriodForm, formatMoney, formatPercent } from "@/components/rreo";
import { RGF_ANEXO_DIVIDA, lastRgfOfEachYear, pickRgf } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Dívida municipal",
  description:
    "Dívida consolidada de Gravataí, o quanto ela representa da receita e os limites da Lei de Responsabilidade Fiscal, segundo o Relatório de Gestão Fiscal entregue ao Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

export default async function DividasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sp = await searchParams;
  const { periods, doc } = await pickRgf(RGF_ANEXO_DIVIDA, sp.periodo);
  const s = doc ? debtSummary(doc.rows) : null;
  const unit = doc?.periodicidade === "S" ? "semestre" : "quadrimestre";
  const val = (cod: string) => (s ? (s.get(cod)?.values[s.latest] ?? null) : null);
  const dcl = val(RGF_DEBT.dcl);
  const alerta = val(RGF_DEBT.limiteAlerta);
  const senado = val(RGF_DEBT.limiteSenado);
  const situation =
    dcl === null || alerta === null || senado === null
      ? null
      : dcl > senado
        ? "Acima do limite do Senado Federal."
        : dcl > alerta
          ? "Abaixo do limite do Senado, mas acima do limite de alerta."
          : "Abaixo do limite de alerta e do limite do Senado Federal.";
  const history = doc
    ? (await lastRgfOfEachYear(RGF_ANEXO_DIVIDA))
        .map((d) => ({ d, s: debtSummary(d.rows) }))
        .filter((x) => x.s !== null)
    : [];

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Dívida municipal"
        description="Quanto a Prefeitura deve, descontado o dinheiro em caixa, e quanto isso representa da receita. Os números são os do Relatório de Gestão Fiscal (RGF) entregue ao Tesouro Nacional, sem cálculos nossos."
      />
      <div className="container-page space-y-8 py-8">
        {!doc || !s ? (
          <AwaitingCollection what="relatórios de dívida" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <RreoPeriodForm periods={periods} current={doc} unit={unit} />

            <section aria-labelledby="resumo" className="space-y-3">
              <h2 id="resumo" className="text-xl font-semibold">
                {s.columns[s.latest]} de {doc.exercicio}
              </h2>
              <dl className="grid divide-y divide-border rounded-xl border border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">Dívida consolidada líquida</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(dcl)}</dd>
                  {s.previous >= 0 && (
                    <dd className="mt-1 text-sm text-muted-foreground">
                      No fim do ano anterior: {formatMoney(s.get(RGF_DEBT.dcl)?.values[s.previous])}
                    </dd>
                  )}
                </div>
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">
                    Dívida líquida / receita corrente líquida ajustada
                  </dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">
                    {formatPercent(val(RGF_DEBT.pctDcl))}
                  </dd>
                </div>
                <div className="p-4">
                  <dt className="text-sm text-muted-foreground">
                    Limites da Lei de Responsabilidade Fiscal
                  </dt>
                  <dd className="mt-1 text-sm tabular-nums">
                    Alerta: {formatMoney(alerta)}
                    <br />
                    Senado Federal: {formatMoney(senado)}
                  </dd>
                  {situation && <dd className="mt-1 text-sm font-medium">{situation}</dd>}
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Dívida consolidada é o total de financiamentos, parcelamentos e precatórios em
                atraso. A dívida líquida desconta o dinheiro em caixa e outros haveres. Limites e
                percentuais são os informados no próprio relatório.
              </p>
            </section>

            <section aria-labelledby="detalhe" className="space-y-3">
              <h2 id="detalhe" className="text-xl font-semibold">
                Composição
              </h2>
              <div
                className="overflow-x-auto rounded-xl border border-border"
                role="region"
                aria-label="Composição da dívida com rolagem"
                tabIndex={0}
              >
                <table className="w-full min-w-[600px] text-left text-sm">
                  <caption className="sr-only">
                    Composição da dívida de Gravataí, {s.columns[s.latest]} de {doc.exercicio}
                  </caption>
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Conta
                      </th>
                      {s.previous >= 0 && (
                        <th scope="col" className="px-3 py-2 text-right font-medium">
                          Fim de {doc.exercicio - 1}
                        </th>
                      )}
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        {s.columns[s.latest]}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.lines.map((l, i) => {
                      const fmt = l.percent ? formatPercent : formatMoney;
                      return (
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
                          {s.previous >= 0 && (
                            <td className="px-3 py-2 text-right tabular-nums">
                              {fmt(l.values[s.previous])}
                            </td>
                          )}
                          <td className="px-3 py-2 text-right tabular-nums">
                            {fmt(l.values[s.latest])}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {history.length > 1 && (
              <section aria-labelledby="evolucao" className="space-y-3">
                <h2 id="evolucao" className="text-xl font-semibold">
                  Evolução por ano
                </h2>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {history.map(({ d, s: h }) => (
                    <li
                      key={d.exercicio}
                      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="font-medium">
                        {d.exercicio}{" "}
                        <span className="text-sm font-normal text-muted-foreground">
                          ({h!.columns[h!.latest]})
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {formatMoney(h!.get(RGF_DEBT.dcl)?.values[h!.latest])} ·{" "}
                        {formatPercent(h!.get(RGF_DEBT.pctDcl)?.values[h!.latest])} da receita
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <RgfSource doc={doc} unit={unit} />
          </>
        )}
      </div>
    </>
  );
}
