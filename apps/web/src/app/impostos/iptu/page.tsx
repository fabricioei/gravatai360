import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  IPTU_CALENDAR,
  IPTU_EXEMPTION_LIMIT_UFM,
  IPTU_GOOD_PAYER,
  IPTU_KINDS,
  TAX_SERVICES,
  TAX_SOURCES,
  UFM,
  USE_LABEL,
  formatBRL,
  formatDay,
  formatRate,
  ufmToCents,
  type IptuUse,
} from "@g360/shared";
import { PageHeader, headerButton } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import {
  Ext,
  QuickAnswers,
  TaxRevenue,
  TaxSection,
  TaxSources,
  longDay,
  reais,
  shortDay,
} from "@/components/tax";
import { getPublishedIptuRule } from "@/lib/tax";
import { PageSection } from "@/components/page-layout";
import { withShare } from "@/lib/share-cards";
import { PageShare } from "@/components/page-share";

export const metadata: Metadata = withShare("iptu", {
  title: "IPTU",
  description:
    "IPTU de Gravataí em linguagem simples: quem paga, como é calculado, quando vence, descontos, quem é isento e onde tirar a guia, com a lei de cada regra.",
});
export const dynamic = "force-dynamic";

const pct = (r: string) =>
  `${(Number(r) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
const ufmFmt = (n: number) => n.toLocaleString("pt-BR");
const cal = IPTU_CALENDAR;
const month = (iso: string) => formatDay(new Date(`${iso}T00:00:00Z`), { month: "long" });

export default async function IptuPage() {
  const published = await getPublishedIptuRule().catch(() => null);
  const exemptionLimit = reais(ufmToCents(IPTU_EXEMPTION_LIMIT_UFM));

  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="IPTU: o imposto da casa e do terreno"
        description="Todo ano, quem tem imóvel na zona urbana paga o IPTU à Prefeitura. Aqui está, sem juridiquês, como ele é calculado, quando vence, como pagar menos e onde tirar a guia."
        actions={
          <>
            <Link href="/impostos/simulador" className={headerButton.solid}>
              Simular o meu IPTU
            </Link>
            <a
              href={TAX_SERVICES.guiasIptu}
              target="_blank"
              rel="noopener noreferrer"
              className={headerButton.outline}
            >
              Tirar a guia na Prefeitura
            </a>
          </>
        }
      >
        <PageShare
          path="/impostos/iptu"
          title="IPTU de Gravataí"
          text="Como é calculado o IPTU de Gravataí, o que muda com a nova planta e onde tirar a guia:"
          imageBase="/imagem/iptu"
        />
      </PageHeader>

      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        <section
          aria-labelledby="prazo"
          className="grid grid-cols-1 gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16"
          data-stagger
        >
          <div className="rounded-[1.75rem] bg-accent-soft p-6 sm:p-10">
            <p className="label-mono text-accent-strong">IPTU {cal.fiscalYear}</p>
            <h2
              id="prazo"
              className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
            >
              {pct(cal.singlePayment.discount)} de desconto pagando tudo de uma vez até{" "}
              {longDay(cal.singlePayment.until)}
            </h2>
            <p className="mt-3 text-foreground/80">
              Ou em {cal.installments.length} parcelas, de {month(cal.installments[0])} a{" "}
              {month(cal.installments[cal.installments.length - 1]!)}.
            </p>
          </div>
          <dl className="divide-y divide-border border-y border-border">
            <div className="py-6">
              <dt className="label-mono text-muted-foreground">Bom pagador</dt>
              <dd className="figure mt-2 text-4xl">até 10%</dd>
              <dd className="mt-2 text-sm text-muted-foreground">
                para quem pagou todas as parcelas em dia nos anos anteriores. Soma-se ao desconto da
                cota única.
              </dd>
            </div>
            <div className="py-6">
              <dt className="label-mono text-muted-foreground">IPTU Verde</dt>
              <dd className="figure mt-2 text-4xl">até 10%</dd>
              <dd className="mt-2 text-sm text-muted-foreground">
                para imóveis com práticas sustentáveis, como placa solar ou captação de chuva.
              </dd>
            </div>
          </dl>
        </section>

        <Link
          href="/impostos/iptu/o-que-muda"
          className="group flex flex-col gap-4 border-y border-border py-8 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            <span className="label-mono text-muted-foreground">Nova planta de valores</span>
            <span className="mt-2 block text-balance text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
              O IPTU mudou para 2027. Veja quanto o seu pode mudar.
            </span>
          </span>
          <span className="press inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-full bg-foreground px-6 text-sm font-medium text-background sm:self-auto">
            Entender a mudança
            <ArrowRight
              className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>

        <QuickAnswers
          id="entenda"
          rows={[
            {
              q: "O que é?",
              a: "O Imposto Predial e Territorial Urbano. É cobrado uma vez por ano sobre imóveis na zona urbana: casa, apartamento, sala, galpão ou terreno. O dinheiro vai para o caixa geral da Prefeitura.",
            },
            {
              q: "Quem paga?",
              a: "O proprietário, quem tem o domínio útil ou quem tem a posse do imóvel (art. 187). A cobrança sai no nome de quem está no cadastro imobiliário. Se o imóvel é alugado, quem paga é combinado no contrato, mas a dívida continua ligada ao imóvel.",
            },
            {
              q: "Como é calculado?",
              a: (
                <>
                  A Prefeitura estima quanto o imóvel vale, o <strong>valor venal</strong>, pelo
                  tamanho, pela localização e pelo tipo de construção, e aplica alíquotas por faixa.
                  Quanto mais caro o imóvel, maior a alíquota sobre a parte mais cara. O valor venal
                  aparece no carnê. Em 2027 entra uma nova planta de valores, com alíquotas menores
                  e aumento gradual até 2030.
                </>
              ),
            },
            {
              q: "Quando vence?",
              a: `Cota única com ${pct(cal.singlePayment.discount)} de desconto até ${longDay(cal.singlePayment.until)}, ou ${cal.installments.length} parcelas mensais, a primeira em ${longDay(cal.installments[0])}.`,
            },
            {
              q: "Onde tiro a guia?",
              a: (
                <>
                  No <Ext href={TAX_SERVICES.guiasIptu}>autoatendimento da Prefeitura</Ext>, com o
                  número do cadastro imobiliário que está na primeira folha do carnê. Dá para pagar
                  por Pix ou QR Code. A certidão negativa de débitos sai no mesmo{" "}
                  <Ext href={TAX_SERVICES.certidao}>autoatendimento</Ext>.
                </>
              ),
            },
            {
              q: "Vem mais alguma coisa junto?",
              a: "Sim. O carnê também traz a Taxa de Coleta de Lixo, que é outra cobrança, calculada pela área do imóvel. Os descontos de bom pagador e do IPTU Verde valem só sobre o imposto; o desconto da cota única vale sobre o total.",
            },
          ]}
          footer="Respostas a partir do Código Tributário (LC nº 09/2023, arts. 175 a 201) e do Decreto nº 24.795/2026. Não é opinião do portal."
        />

        <TaxSection
          id="calendario"
          label="Calendário"
          title={`Datas do IPTU ${cal.fiscalYear}`}
          description="Vale sempre a data impressa na guia."
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
            <div className="border-t-2 border-foreground pt-5">
              <p className="label-mono text-muted-foreground">Cota única</p>
              <p className="mt-2 text-4xl font-semibold tracking-[-0.045em] tabular-nums">
                {shortDay(cal.singlePayment.until)}
              </p>
              <p className="mt-2 text-muted-foreground">
                {pct(cal.singlePayment.discount)} de desconto sobre o total (imposto e taxa de
                lixo).
              </p>
            </div>
            <ol className="grid grid-cols-2 border-t border-border sm:grid-cols-5" data-stagger>
              {cal.installments.map((d, i) => (
                <li key={d} className="border-b border-border py-4 pr-4">
                  <span className="label-mono text-muted-foreground">{i + 1}ª parcela</span>
                  <span className="mt-1 block text-lg font-medium tabular-nums">{shortDay(d)}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="text-xs text-muted-foreground">
            Fonte: <Ext href={cal.source.url}>{cal.source.label}</Ext>.
          </p>
        </TaxSection>

        <TaxSection
          id="descontos"
          label="Pague menos"
          title="Descontos que a lei permite"
          description="Os descontos podem se somar (art. 201, § 4º). O do bom pagador já vem aplicado na guia; não precisa pedir."
        >
          <div className="data-plain" role="region" aria-label="Descontos do IPTU" tabIndex={0}>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="data-head text-left">
                <tr>
                  <th scope="col" className="p-3">
                    Desconto
                  </th>
                  <th scope="col" className="p-3">
                    Quem tem direito
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Quanto
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <th scope="row" className="p-3 text-left font-medium">
                    Cota única
                  </th>
                  <td className="p-3">
                    Quem paga tudo de uma vez até {longDay(cal.singlePayment.until)}.
                  </td>
                  <td className="p-3 text-right tabular-nums">{pct(cal.singlePayment.discount)}</td>
                </tr>
                {IPTU_GOOD_PAYER.filter((g) => g.years > 0).map((g) => (
                  <tr key={g.years}>
                    <th scope="row" className="p-3 text-left font-medium">
                      Bom pagador, {g.years} {g.years === 1 ? "ano" : "anos"}
                    </th>
                    <td className="p-3">
                      Todas as parcelas pagas até o vencimento{" "}
                      {g.years === 1 ? "no ano anterior" : `nos ${g.years} anos anteriores`}.
                    </td>
                    <td className="p-3 text-right tabular-nums">{pct(g.discount)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="p-3 text-left font-medium">
                    IPTU Verde
                  </th>
                  <td className="p-3">
                    Imóvel com captação de chuva, reuso de água, tratamento de esgoto, aquecimento
                    ou energia solar, quintal ou calçada verde. O certificado é pedido até 30 de
                    setembro para valer no ano seguinte, com certidões negativas.
                  </td>
                  <td className="p-3 text-right tabular-nums">até 10%</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Base legal: art. 201 do Código Tributário. O percentual de cada prática do IPTU Verde é
            definido em decreto. Quem atrasa uma parcela perde o desconto de bom pagador e volta a
            ter direito depois de pagar um ano inteiro em dia (§ 3º).
          </p>
        </TaxSection>

        <TaxSection
          id="aliquotas"
          label="Como é a conta"
          title="Alíquotas por faixa de valor"
          description={
            <>
              As alíquotas caíram a partir de 2027, junto com a nova planta de valores (LC nº
              16/2026).{" "}
              <Link
                href="/impostos/iptu/o-que-muda"
                className="font-medium text-accent-strong underline underline-offset-4"
              >
                Veja o que muda
              </Link>
              . Funciona como o Imposto de Renda: a parte do valor venal que cai na 1ª faixa paga a
              menor alíquota, a parte que cai na 2ª paga a seguinte, e assim por diante (art. 177,
              §§ 5º e 6º). A lei fixa as faixas em UFM; os valores em reais usam a UFM de {UFM.year}
              , R$ {UFM.value.replace(".", ",")}.
            </>
          }
        >
          <div className="grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-2">
            {IPTU_KINDS.map((k) => (
              <div key={k.key} className="data-plain">
                <table className="w-full text-sm">
                  <caption className="pb-3 text-left">
                    <span className="block text-base font-semibold tracking-[-0.02em]">
                      {k.label}
                    </span>
                    <span className="text-xs text-muted-foreground">{k.article}</span>
                  </caption>
                  <thead className="data-head text-left">
                    <tr>
                      <th scope="col" className="p-3">
                        Parte do valor venal
                      </th>
                      <th scope="col" className="p-3 text-right font-normal">
                        Até 2026
                      </th>
                      <th scope="col" className="p-3 text-right">
                        A partir de 2027
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {k.brackets.map((b, i) => {
                      const from = i === 0 ? 0 : k.brackets[i - 1]!.upToUfm!;
                      return (
                        <tr key={b.rate}>
                          <td className="p-3">
                            {b.upToUfm === undefined ? (
                              <>acima de {reais(ufmToCents(from))}</>
                            ) : from === 0 ? (
                              <>até {reais(ufmToCents(b.upToUfm))}</>
                            ) : (
                              <>
                                de {reais(ufmToCents(from))} a {reais(ufmToCents(b.upToUfm))}
                              </>
                            )}
                            <span className="block text-xs text-muted-foreground">
                              {b.upToUfm === undefined
                                ? `acima de ${ufmFmt(from)} UFM`
                                : from === 0
                                  ? `até ${ufmFmt(b.upToUfm)} UFM`
                                  : `${ufmFmt(from)} a ${ufmFmt(b.upToUfm)} UFM`}
                            </span>
                          </td>
                          <td className="p-3 text-right tabular-nums text-muted-foreground line-through decoration-1">
                            {formatRate(k.previous[i]!.rate)}
                          </td>
                          <td className="p-3 text-right text-base font-semibold tabular-nums">
                            {formatRate(b.rate)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <div className="max-w-3xl space-y-3 text-sm leading-relaxed">
            <p>
              <strong>Por que terreno vazio paga mais?</strong> A lei cobra alíquotas maiores de
              terreno sem construção, e também de obra parada, ruína ou construção provisória (art.
              177, § 7º). A cidade é dividida em três zonas fiscais; a zona 1 tem as maiores
              alíquotas.
            </p>
            <p>
              <strong>Como a Prefeitura chega ao valor venal?</strong> Terreno: área × preço do m²
              da face de quarteirão (planta de valores), corrigida pela profundidade. Construção:
              área construída × preço do m² conforme o tipo e o acabamento registrados no cadastro.
              A nova planta vale a partir de 2027; depois, os preços são revistos por decreto pelo
              menos a cada 4 anos, com a primeira revisão só a partir de 2031 (art. 181).
            </p>
          </div>
        </TaxSection>

        <TaxSection
          id="isencoes"
          label="Quem não paga"
          title="Isenções e imunidades"
          description="A isenção precisa ser pedida à Prefeitura e começa a valer no ano seguinte ao pedido (art. 199, § 1º)."
        >
          <div className="grid grid-cols-1 gap-x-16 gap-y-10 md:grid-cols-2">
            <div className="border-t border-border pt-6">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">Pessoas e famílias</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Em geral, para imóvel com valor venal até 40.000 UFM ({exemptionLimit} em {UFM.year}
                ).
              </p>
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed">
                <li>
                  Maiores de 60 anos com renda familiar de até 3 salários mínimos, sem outro imóvel,
                  em imóvel só residencial.
                </li>
                <li>
                  Proprietário com renda de até 1,5 salário mínimo que mora no imóvel e não tem
                  outro.
                </li>
                <li>
                  Viúvo(a) ou órfão menor com renda familiar de até 3 salários mínimos, que usa o
                  imóvel como residência.
                </li>
                <li>
                  Pessoa com deficiência sem condição de trabalhar ou com doença crônica grave e
                  incapacitante, com renda familiar de até 3 salários mínimos.
                </li>
                <li>
                  Casa atingida por enchente com emergência ou calamidade decretada (por 5 anos).
                </li>
                <li>Ex-combatente da Segunda Guerra que mora no imóvel, ou a viúva.</li>
              </ul>
            </div>
            <div className="border-t border-border pt-6">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">Imóveis e entidades</h3>
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed">
                <li>Templos de qualquer culto, mesmo alugados (imunidade).</li>
                <li>
                  Imóveis da União, do Estado e do Município, de partidos, sindicatos de
                  trabalhadores e instituições de educação e assistência social sem fins lucrativos.
                </li>
                <li>
                  Associações beneficentes, religiosas, culturais, esportivas e recreativas, na
                  parte usada para as suas finalidades.
                </li>
                <li>Imóveis cedidos de graça ao poder público por pelo menos 1 ano.</li>
                <li>Imóveis de preservação histórica.</li>
                <li>
                  Área rural produtiva dentro da zona urbana, com 5.000 m² ou mais, pedida até 30 de
                  setembro (art. 197).
                </li>
              </ul>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Resumo dos arts. 197 a 199 do Código Tributário; cada caso tem documentos e condições
            próprias. Áreas de preservação permanente (APP e APA) podem ser descontadas da metragem,
            com laudo (art. 177, § 10).
          </p>
        </TaxSection>

        <TaxRevenue tax="iptu" id="arrecadacao" />

        {published && (
          <PageSection
            id="planta"
            label="Planta de valores"
            title={<>Exercício {published.fiscalYear}</>}
            description={
              <>
                {published.rule.name} · vigente desde{" "}
                {formatDay(new Date(`${published.rule.effectiveFrom}T00:00:00Z`))}
              </>
            }
            aside={
              <>
                <p>
                  <SourceLink
                    href={published.rule.legalBasisUrl}
                    label={`Base legal: ${published.rule.legalBasis}`}
                  />
                </p>
                <p>
                  <Link
                    href="/impostos/simulador/planta"
                    className="font-medium text-accent-strong underline"
                  >
                    Calcular pela planta de valores
                  </Link>
                </p>
              </>
            }
          >
            <div className="data-plain" role="region" aria-label="Tabela de alíquotas" tabIndex={0}>
              <table className="w-full text-left text-sm">
                <thead className="data-head">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      Uso
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Valor venal até
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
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
            <div
              className="max-h-[60vh] overflow-auto border-y border-border"
              role="region"
              aria-label="Tabela da planta de valores"
              tabIndex={0}
            >
              <table className="w-full text-left text-sm">
                <thead className="data-head sticky top-0 bg-background">
                  <tr>
                    <th scope="col" className="px-5 py-2">
                      Zona
                    </th>
                    <th scope="col" className="px-5 py-2 text-right">
                      Valor do m² do terreno
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {published.rule.zones.map((z) => (
                    <tr key={z.key} className="border-t border-border">
                      <th scope="row" className="px-5 py-2 font-normal">
                        {z.label}
                      </th>
                      <td className="px-5 py-2 text-right tabular-nums">
                        {formatBRL(Number(z.landValuePerM2))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PageSection>
        )}

        <TaxSources
          sources={[
            TAX_SOURCES.codigo,
            TAX_SOURCES.lc16,
            TAX_SOURCES.iptu2027,
            TAX_SOURCES.ufm2026,
          ]}
          extra=" A nova planta de valores (preço do m² rua por rua) está no anexo da LC nº 16/2026 e ainda não é pesquisável aqui; por isso o simulador usa o valor venal que vem no carnê."
        />
      </div>
    </>
  );
}
