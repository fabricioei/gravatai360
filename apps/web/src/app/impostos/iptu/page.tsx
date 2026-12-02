import type { Metadata } from "next";
import Link from "next/link";
import { USE_LABEL, formatBRL, formatDay, type IptuUse } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { getPublishedIptuRule } from "@/lib/tax";

export const metadata: Metadata = {
  title: "IPTU",
  description: "Regras vigentes do IPTU em Gravataí: alíquotas, planta de valores e base legal.",
};
export const dynamic = "force-dynamic";

const pct = (r: string) =>
  `${(Number(r) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;

export default async function IptuPage() {
  const published = await getPublishedIptuRule().catch(() => null);
  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="IPTU"
        description="Como o IPTU de Gravataí é calculado: valor venal do imóvel, alíquotas por uso e descontos, com a lei de origem."
      />
      <div className="container-page space-y-8 py-8">
        {!published ? (
          <p className="text-muted-foreground">
            As regras do IPTU ainda não foram publicadas aqui. Elas entram depois de conferidas na
            legislação municipal.{" "}
            <Link href="/fontes" className="underline">
              Ver a situação das fontes
            </Link>
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">Exercício {published.fiscalYear}</h2>
              <p className="text-sm text-muted-foreground">
                {published.rule.name} · vigente desde{" "}
                {formatDay(new Date(`${published.rule.effectiveFrom}T00:00:00Z`))}
              </p>
              <SourceLink
                href={published.rule.legalBasisUrl}
                label={`Base legal: ${published.rule.legalBasis}`}
              />
              <p>
                <Link
                  href="/impostos/simulador"
                  className="font-medium text-accent-strong underline"
                >
                  Simular o IPTU do meu imóvel
                </Link>
              </p>
            </div>
            <section aria-labelledby="aliquotas" className="space-y-3">
              <h2 id="aliquotas" className="text-lg font-semibold">
                Alíquotas (
                {published.rule.rateMode === "marginal"
                  ? "progressivas por faixa"
                  : "a faixa define a alíquota de todo o valor"}
                )
              </h2>
              <div
                className="overflow-x-auto rounded-2xl border border-border"
                role="region"
                aria-label="Tabela de alíquotas"
                tabIndex={0}
              >
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Uso
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Valor venal até
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Alíquota
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.keys(USE_LABEL) as IptuUse[]).flatMap((u) =>
                      published.rule.rates[u].map((b, i) => (
                        <tr key={`${u}${i}`} className="border-t border-border">
                          <th scope="row" className="px-3 py-2 font-normal">
                            {i === 0 ? USE_LABEL[u] : ""}
                          </th>
                          <td className="px-3 py-2">
                            {b.upTo ? formatBRL(Number(b.upTo)) : "sem limite"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{pct(b.rate)}</td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
              {published.rule.singlePaymentDiscount && (
                <p className="text-sm">
                  Desconto para pagamento à vista: {pct(published.rule.singlePaymentDiscount)}.
                </p>
              )}
              {published.rule.minimumTax && (
                <p className="text-sm">
                  Imposto mínimo: {formatBRL(Number(published.rule.minimumTax))}.
                </p>
              )}
            </section>
            <section aria-labelledby="planta" className="space-y-3">
              <h2 id="planta" className="text-lg font-semibold">
                Planta de valores ({published.rule.zones.length} zonas)
              </h2>
              <div
                className="max-h-[60vh] overflow-auto rounded-2xl border border-border"
                role="region"
                aria-label="Tabela da planta de valores"
                tabIndex={0}
              >
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Zona
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Valor do m² do terreno
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {published.rule.zones.map((z) => (
                      <tr key={z.key} className="border-t border-border">
                        <th scope="row" className="px-3 py-2 font-normal">
                          {z.label}
                        </th>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatBRL(Number(z.landValuePerM2))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}
