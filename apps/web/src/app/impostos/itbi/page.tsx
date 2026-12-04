import type { Metadata } from "next";
import {
  ITBI,
  TAX_SERVICES,
  TAX_SOURCES,
  TaxInputError,
  UFM,
  estimateItbi,
  formatRate,
  parseReais,
  ufmToCents,
  type ItbiEstimate,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Ext, QuickAnswers, TaxRevenue, TaxSection, TaxSources, reais } from "@/components/tax";

export const metadata: Metadata = {
  title: "ITBI",
  description:
    "ITBI de Gravataí, o imposto pago ao comprar um imóvel: alíquota, desconto para financiamento, isenção da primeira casa, prazos e uma calculadora, com a lei de cada regra.",
};
export const dynamic = "force-dynamic";

type Search = Record<string, string | undefined>;
const field =
  "h-12 w-full rounded-2xl border border-border bg-surface px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default async function ItbiPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  let result: ItbiEstimate | null = null;
  let error: string | null = null;
  if (sp.valor !== undefined) {
    try {
      const base = parseReais(sp.valor, "o valor do imóvel");
      const financed = sp.financiado?.trim() ? parseReais(sp.financiado, "o valor financiado") : 0n;
      result = estimateItbi(base, financed);
    } catch (e) {
      if (e instanceof TaxInputError) error = e.message;
      else throw e;
    }
  }
  const firstLand = reais(ufmToCents(ITBI.firstLandUfm));
  const firstHome = reais(ufmToCents(ITBI.firstHomeUfm));

  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="ITBI: o imposto de quem compra imóvel"
        description="Ao comprar casa, apartamento ou terreno em Gravataí, quem compra paga o ITBI à Prefeitura antes da escritura. Veja quanto é, quando dá para pagar menos e faça a conta."
      />

      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        <div className="stat-row" data-stagger>
          <div>
            <p className="text-sm text-muted-foreground">Alíquota geral</p>
            <p className="stat-value">{formatRate(ITBI.rate)}</p>
            <p className="mt-1 text-xs text-muted-foreground">do valor do imóvel</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Parte financiada (SFH)</p>
            <p className="stat-value">{formatRate(ITBI.financedRate)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              até o teto do Minha Casa Minha Vida
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Primeira casa própria</p>
            <p className="stat-value">Isenta</p>
            <p className="mt-1 text-xs text-muted-foreground">até {firstHome}, com condições</p>
          </div>
        </div>

        <QuickAnswers
          id="entenda"
          rows={[
            {
              q: "O que é?",
              a: "O Imposto sobre a Transmissão de Bens Imóveis. É cobrado quando um imóvel ou um direito sobre ele muda de dono por compra, permuta ou outra transação paga. Herança e doação não pagam ITBI: elas pagam um imposto estadual (ITCD).",
            },
            {
              q: "Quem paga?",
              a: "Quem compra (art. 233). Na permuta, cada um paga sobre o imóvel que recebe; na cessão de direitos, quem recebe o direito.",
            },
            {
              q: "Sobre qual valor?",
              a: "Sobre o valor venal que a Prefeitura estima na hora da transação (a estimativa fiscal) ou sobre o valor declarado na guia, o que for maior (art. 234). Dívidas e financiamentos do imóvel não são descontados.",
            },
            {
              q: "Quando pagar?",
              a: `Antes de assinar a escritura ou de registrar o imóvel. A Prefeitura tem até 10 dias úteis para fazer a estimativa, que vale ${ITBI.estimateValidDays} dias; a guia vence em até ${ITBI.payWithinDays} dias depois de emitida (arts. 234 e 240). O cartório só registra com o ITBI pago.`,
            },
            {
              q: "Onde pedir?",
              a: (
                <>
                  O pedido de estimativa fiscal é feito à Secretaria Municipal da Fazenda (art. 234,
                  § 3º). Serviços e guias da Prefeitura ficam no{" "}
                  <Ext href={TAX_SERVICES.autoatendimento}>autoatendimento da Prefeitura</Ext>.
                </>
              ),
            },
          ]}
          footer="Respostas a partir do Código Tributário (LC nº 09/2023, arts. 230 a 250). Não é opinião do portal."
        />

        <TaxSection
          id="calculadora"
          label="Faça a conta"
          title="Quanto vou pagar de ITBI?"
          description="Use o valor de compra ou o valor venal estimado pela Prefeitura, o que for maior. Se tiver financiamento pelo Sistema Financeiro da Habitação, informe quanto foi financiado (o FGTS usado na compra também conta)."
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
            <form
              method="get"
              action="/impostos/itbi#calculadora"
              className="panel h-fit space-y-5 p-5 sm:p-8"
            >
              <div className="space-y-2">
                <label htmlFor="valor" className="text-sm font-semibold">
                  Valor do imóvel (R$)
                </label>
                <input
                  id="valor"
                  name="valor"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Ex.: 300.000,00"
                  defaultValue={sp.valor ?? ""}
                  className={field}
                  required
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="financiado" className="text-sm font-semibold">
                  Valor financiado pelo SFH, com FGTS (R$, opcional)
                </label>
                <input
                  id="financiado"
                  name="financiado"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Ex.: 200.000,00"
                  defaultValue={sp.financiado ?? ""}
                  className={field}
                />
              </div>
              <button
                type="submit"
                className="press h-12 w-full rounded-full bg-foreground px-6 text-base font-medium text-background"
              >
                Calcular
              </button>
              <p className="text-xs text-muted-foreground">Nada do que você digita é guardado.</p>
            </form>

            <div aria-live="polite" className="space-y-4">
              {error && (
                <p role="alert" className="rounded-2xl bg-muted p-4 text-danger">
                  {error}
                </p>
              )}
              {!result && !error && (
                <p className="panel p-6 leading-relaxed text-muted-foreground sm:p-8">
                  Digite o valor do imóvel e toque em Calcular.
                </p>
              )}
              {result && (
                <div className="relative isolate overflow-hidden rounded-[2rem] p-2 sm:p-3">
                  <div className="mesh -z-10" aria-hidden="true" />
                  <div className="glass p-6 sm:p-8">
                    <p className="pill">Estimativa</p>
                    <p className="mt-5 text-sm text-muted-foreground">ITBI a pagar</p>
                    <p className="mt-1 text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">
                      {reais(result.taxCents)}
                    </p>
                    <dl className="mt-6 divide-y divide-border text-sm">
                      {result.financedCents > 0n && (
                        <div className="flex justify-between gap-4 py-2.5">
                          <dt>
                            {reais(result.financedCents)} financiados ×{" "}
                            {formatRate(ITBI.financedRate)}
                          </dt>
                          <dd className="tabular-nums">{reais(result.financedTaxCents)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-4 py-2.5">
                        <dt>
                          {reais(result.baseCents - result.financedCents)}
                          {result.financedCents > 0n ? " restantes" : ""} × {formatRate(ITBI.rate)}
                        </dt>
                        <dd className="tabular-nums">{reais(result.restTaxCents)}</dd>
                      </div>
                    </dl>
                    {result.financedCents > 0n && (
                      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                        A alíquota de 0,5% vale só até o teto de preço do Minha Casa Minha Vida para
                        Gravataí (art. 237, I). Acima disso, a Prefeitura cobra 3%.
                      </p>
                    )}
                    {result.baseCents <= ufmToCents(ITBI.firstHomeUfm) && (
                      <p className="mt-4 text-sm leading-relaxed">
                        <strong>Pode ser isento:</strong> se for a sua primeira casa própria, o
                        valor está abaixo do limite de {firstHome}. Veja as condições abaixo.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </TaxSection>

        <TaxSection
          id="isencoes"
          label="Quem não paga"
          title="Isenções e casos sem imposto"
          description="A isenção é pedida junto com a estimativa fiscal, com os documentos que comprovam a situação (art. 245)."
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-[1.75rem] border border-border bg-surface p-6 sm:p-8">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">Primeira aquisição</h3>
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed">
                <li>
                  <strong>Casa própria</strong> avaliada em até{" "}
                  {ITBI.firstHomeUfm.toLocaleString("pt-BR")} UFM ({firstHome} em {UFM.year}).
                </li>
                <li>
                  <strong>Terreno para construir a casa própria</strong> avaliado em até{" "}
                  {ITBI.firstLandUfm.toLocaleString("pt-BR")} UFM ({firstLand} em {UFM.year}). É
                  preciso apresentar a licença para construir em até 12 meses.
                </li>
                <li>
                  Vale para quem (e o cônjuge) não tem outro imóvel em Gravataí e vai morar no
                  imóvel. Não vale para casa de lazer ou veraneio.
                </li>
              </ul>
            </div>
            <div className="rounded-[1.75rem] border border-border bg-surface p-6 sm:p-8">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">
                Não há ITBI, entre outros
              </h3>
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed">
                <li>Promessa de compra e venda (o imposto vem na escritura).</li>
                <li>Usucapião sem pagamento e transmissão de direitos de posse.</li>
                <li>Extinção de condomínio, até a parte de cada um.</li>
                <li>
                  Imóvel colocado no capital de uma empresa, se ela não for do ramo imobiliário.
                </li>
                <li>Permuta entre vizinhos para acertar lotes trocados no registro.</li>
              </ul>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Resumo dos arts. 242 a 244 do Código Tributário. A Lei Municipal nº 4.854/2024 também
            autoriza isenção para beneficiários do Minha Casa Minha Vida Reconstrução.
          </p>
        </TaxSection>

        <TaxRevenue tax="itbi" id="arrecadacao" />

        <TaxSources sources={[TAX_SOURCES.codigo, TAX_SOURCES.lei4854, TAX_SOURCES.ufm2026]} />
      </div>
    </>
  );
}
