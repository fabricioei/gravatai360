import type { Metadata } from "next";
import Link from "next/link";
import { DCA_TAXES, dcaTax } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { AwaitingCollection, OfficialDataNote } from "@/components/procurement";
import { formatMoney } from "@/components/rreo";
import { listDca } from "@/lib/budget";

export const metadata: Metadata = {
  title: "ISS",
  description:
    "Quanto Gravataí arrecada com o ISS (Imposto sobre Serviços) a cada ano, segundo a Declaração de Contas Anuais enviada ao Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

export default async function IssPage() {
  const docs = await listDca().catch(() => []);
  const rows = docs.map((d) => ({ d, iss: dcaTax(d.rows, "iss") }));
  const latest = docs[0];

  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="ISS"
        description="O Imposto sobre Serviços é cobrado de empresas e profissionais que prestam serviços na cidade. Aqui está quanto a Prefeitura arrecadou com ele, ano a ano, com a fonte oficial."
      />
      <div className="container-page max-w-4xl space-y-8 py-8">
        <section aria-labelledby="arrecadacao" className="space-y-3">
          <h2 id="arrecadacao" className="text-lg font-semibold">
            Arrecadação por ano
          </h2>
          {docs.length === 0 ? (
            <AwaitingCollection
              what="dados de arrecadação do ISS"
              source="SICONFI (Tesouro Nacional)"
            />
          ) : (
            <>
              <div
                role="region"
                aria-label="Arrecadação do ISS por ano"
                tabIndex={0}
                className="overflow-x-auto rounded-xl border border-border bg-surface"
              >
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th scope="col" className="p-3 font-medium">
                        Ano
                      </th>
                      <th scope="col" className="p-3 text-right font-medium">
                        Receita bruta realizada
                      </th>
                      <th scope="col" className="p-3 text-right font-medium">
                        Deduções informadas
                      </th>
                      <th scope="col" className="p-3 font-medium">
                        Fonte
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map(({ d, iss }) => (
                      <tr key={d.exercicio}>
                        <th scope="row" className="p-3 text-left font-medium">
                          {d.exercicio}
                        </th>
                        <td className="p-3 text-right tabular-nums">
                          {iss ? formatMoney(iss.bruta) : "Não informado"}
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          {iss && iss.deducoes.length
                            ? iss.deducoes.map((x) => (
                                <span key={x.coluna} className="block">
                                  {formatMoney(x.valor)}{" "}
                                  <span className="text-xs text-muted-foreground">
                                    ({x.coluna})
                                  </span>
                                </span>
                              ))
                            : "—"}
                        </td>
                        <td className="p-3">
                          <SourceLink href={d.url} label={`DCA ${d.exercicio}`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                Conta “{DCA_TAXES.iss.name}” no Anexo I-C da Declaração de Contas Anuais (DCA).
                Valores nominais, sem correção pela inflação, exatamente como enviados pela
                Prefeitura. Não descontamos as deduções: elas aparecem separadas, como na fonte.
              </p>
              {latest && (
                <OfficialDataNote
                  source="SICONFI (Tesouro Nacional)"
                  collectedAt={latest.collectedAt}
                />
              )}
            </>
          )}
        </section>

        <section aria-labelledby="aliquotas" className="space-y-3 border-t border-border pt-6">
          <h2 id="aliquotas" className="text-lg font-semibold">
            Alíquotas
          </h2>
          <p className="text-sm">
            As alíquotas do ISS em Gravataí, por atividade, estão no Código Tributário Municipal.
            Ainda não publicamos essa tabela porque a lei e suas alterações não foram conferidas
            pela equipe. Preferimos não mostrar números sem a base legal.
          </p>
          <p className="text-sm text-muted-foreground">
            Pela lei nacional, o ISS municipal deve ficar entre 2% e 5% do valor do serviço, com
            poucas exceções (Lei Complementar nº 116/2003).{" "}
            <SourceLink
              href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm"
              label="Lei Complementar 116/2003"
            />
          </p>
          <p className="text-sm">
            <Link
              href="/projetos-de-lei?q=tribut"
              className="font-medium text-accent-strong underline"
            >
              Projetos na Câmara que mexem com impostos
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}
