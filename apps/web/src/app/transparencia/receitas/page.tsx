import type { Metadata } from "next";
import { revenueLines, type RevenueLine } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { AwaitingCollection } from "@/components/procurement";
import { RreoPeriodForm, RreoSource, formatMoney, formatPercent } from "@/components/rreo";
import { RREO_ANEXO_RECEITAS, getRreo, pickRreo } from "@/lib/budget";
import { PageRow, PageSection } from "@/components/page-layout";

export const metadata: Metadata = {
  title: "Receitas",
  description:
    "Quanto Gravataí previu e quanto arrecadou, por categoria, segundo o relatório bimestral entregue ao Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

const key = (l: RevenueLine) => `${l.codConta ?? ""}|${l.conta}`;

export default async function ReceitasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sp = await searchParams;
  const { periods, doc } = await pickRreo(RREO_ANEXO_RECEITAS, sp.periodo);
  const data = doc ? revenueLines(doc.rows) : null;
  const previousDoc = doc
    ? await getRreo(doc.exercicio - 1, doc.periodo, RREO_ANEXO_RECEITAS).catch(() => null)
    : null;
  const previous = new Map(
    previousDoc ? revenueLines(previousDoc.rows).lines.map((l) => [key(l), l]) : [],
  );
  const previousTotal = previousDoc ? revenueLines(previousDoc.rows).total : null;

  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Receitas"
        description="Quanto a Prefeitura previu arrecadar no ano e quanto já arrecadou, por categoria. Os números são os do relatório bimestral (RREO) entregue ao Tesouro Nacional, sem somas nem reclassificações nossas."
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        {!doc || !data || data.lines.length === 0 ? (
          <AwaitingCollection what="relatórios de receita" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <PageRow label="Período do relatório">
              <RreoPeriodForm periods={periods} current={doc} />
            </PageRow>

            {data.total && (
              <PageSection
                id="resumo"
                title={
                  <>
                    Até o {doc.periodo}º bimestre de {doc.exercicio}
                  </>
                }
              >
                <dl className="fact-row">
                  <div>
                    <dt className="text-sm text-muted-foreground">
                      Previsto para o ano (atualizado)
                    </dt>
                    <dd className="stat-value">{formatMoney(data.total.previsto)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Arrecadado até o bimestre</dt>
                    <dd className="stat-value">{formatMoney(data.total.arrecadado)}</dd>
                    {previousTotal && (
                      <dd className="mt-1 text-sm text-muted-foreground">
                        Mesmo período de {doc.exercicio - 1}:{" "}
                        {formatMoney(previousTotal.arrecadado)}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Arrecadado / previsto</dt>
                    <dd className="stat-value">{formatPercent(data.total.percentual)}</dd>
                    {data.total.percentual !== null && (
                      <dd className="mt-4 h-1 overflow-hidden rounded-full bg-foreground/10">
                        <span
                          className="grow-x block h-full rounded-full bg-accent-strong"
                          style={{
                            width: `${Math.min(100, Math.max(0, data.total.percentual))}%`,
                          }}
                          aria-hidden="true"
                        />
                      </dd>
                    )}
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  {data.total.conta}. Valores acumulados no ano. A previsão atualizada inclui as
                  alterações feitas no orçamento durante o ano; o percentual é o informado no
                  próprio relatório.
                </p>
              </PageSection>
            )}

            <PageSection id="categorias" title="Por categoria">
              <div
                className="data-plain"
                role="region"
                aria-label="Tabela de receitas por categoria com rolagem"
                tabIndex={0}
              >
                <table className="w-full min-w-[640px] text-left text-sm">
                  <caption className="sr-only">
                    Receitas de Gravataí por categoria até o {doc.periodo}º bimestre de{" "}
                    {doc.exercicio}
                  </caption>
                  <thead className="data-head">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Categoria
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Previsto (atualizado)
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Arrecadado até o bimestre
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        %
                      </th>
                      {previousDoc && (
                        <th scope="col" className="px-3 py-2 text-right font-medium">
                          Arrecadado no mesmo período de {doc.exercicio - 1}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {data.lines.map((l, i) => (
                      <tr key={`${key(l)}${i}`} className="border-t border-border">
                        <th
                          scope="row"
                          className={
                            l.level === 1
                              ? "px-3 py-2 font-semibold"
                              : "px-3 py-2 pl-7 font-normal text-muted-foreground"
                          }
                        >
                          {l.conta}
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(l.previsto)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(l.arrecadado)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatPercent(l.percentual)}
                        </td>
                        {previousDoc && (
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatMoney(previous.get(key(l))?.arrecadado)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Categorias em negrito são grupos; as linhas abaixo de cada uma detalham o grupo e
                não devem ser somadas a ele. Valores do ano anterior não são corrigidos pela
                inflação.
              </p>
            </PageSection>

            <PageRow label="Fonte">
              <RreoSource doc={doc} anexoCode="01" />
            </PageRow>
          </>
        )}
      </div>
    </>
  );
}
