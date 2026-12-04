import type { Metadata } from "next";
import Link from "next/link";
import { ISS_FIXED, ISS_GROUPS, TAX_SOURCES, UFM, formatRate, ufmToCents } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Ext, QuickAnswers, TaxRevenue, TaxSection, TaxSources, reais } from "@/components/tax";

export const metadata: Metadata = {
  title: "ISS",
  description:
    "ISS de Gravataí, o imposto sobre serviços: quem paga, alíquota de cada serviço pela lei municipal, valor fixo de autônomos e quanto a cidade arrecada.",
};
export const dynamic = "force-dynamic";

export default function IssPage() {
  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="ISS: o imposto sobre serviços"
        description="Quem presta serviço em Gravataí, como oficina, salão, clínica, escola ou escritório, paga o ISS à Prefeitura. Veja a alíquota de cada serviço e quanto a cidade arrecada."
      />

      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        <div className="fact-row" data-stagger>
          <div>
            <p className="text-sm text-muted-foreground">Alíquota da maioria dos serviços</p>
            <p className="stat-value">3,5%</p>
            <p className="mt-1 text-xs text-muted-foreground">do preço do serviço</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Bancos, diversões, cartórios</p>
            <p className="stat-value">5%</p>
            <p className="mt-1 text-xs text-muted-foreground">a maior alíquota da tabela</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Ônibus municipal</p>
            <p className="stat-value">1%</p>
            <p className="mt-1 text-xs text-muted-foreground">a menor alíquota da tabela</p>
          </div>
        </div>

        <QuickAnswers
          id="entenda"
          rows={[
            {
              q: "O que é?",
              a: "O Imposto Sobre Serviços de Qualquer Natureza (ISSQN ou ISS). É cobrado sobre o preço dos serviços da lista da lei: consertos, saúde, educação, beleza, construção, informática, transporte e muitos outros.",
            },
            {
              q: "Quem paga?",
              a: "Quem presta o serviço (art. 207). Em vários casos a empresa que contrata o serviço retém o imposto e paga no lugar do prestador (substituição tributária, art. 208).",
            },
            {
              q: "Quanto é?",
              a: "Uma porcentagem do preço do serviço, de 1% a 5% conforme o tipo, pela Tabela I do Código Tributário. A lei proíbe que fique abaixo de 2% na prática, salvo exceções da lei nacional (art. 228).",
            },
            {
              q: "E quem trabalha por conta própria?",
              a: `Autônomo que trabalha sozinho paga um valor fixo por mês, em UFM, em vez da porcentagem (Tabela II). Em ${UFM.year}, isso vai de ${reais(ufmToCents(15))} a ${reais(ufmToCents(35))} por mês, conforme o caso.`,
            },
            {
              q: "E MEI ou Simples Nacional?",
              a: "Pagam o ISS dentro da guia única do Simples, pelas regras da lei federal (art. 209), e não recebem benefícios municipais de ISS (art. 210).",
            },
          ]}
          footer="Respostas a partir do Código Tributário (LC nº 09/2023, arts. 202 a 229), com a Tabela I na redação da LC nº 13/2026. Não é opinião do portal."
        />

        <TaxSection
          id="aliquotas"
          label="Tabela I"
          title="Alíquota de cada serviço"
          description={
            <>
              Os 40 itens da lista de serviços, com a alíquota da maioria dos subitens e as
              exceções. A lista é a mesma da{" "}
              <Ext href={TAX_SOURCES.lc116.url}>lei nacional (LC 116/2003)</Ext>, que permite de 2%
              a 5%.
            </>
          }
        >
          <div
            className="data-plain"
            role="region"
            aria-label="Alíquotas do ISS por item"
            tabIndex={0}
          >
            <table className="w-full min-w-[560px] text-sm">
              <thead className="data-head text-left">
                <tr>
                  <th scope="col" className="w-14 p-3">
                    Item
                  </th>
                  <th scope="col" className="p-3">
                    Serviço
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Alíquota
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ISS_GROUPS.map((g) => (
                  <tr key={g.item} className="align-top">
                    <td className="label-mono p-3 text-muted-foreground">{g.item}</td>
                    <th scope="row" className="p-3 text-left font-normal">
                      <span className="font-medium">{g.title}</span>
                      {g.exceptions && (
                        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                          {g.exceptions.map((x) => (
                            <li key={x.subitem}>
                              <span className="font-medium text-foreground">
                                {formatRate(x.rate)}
                              </span>{" "}
                              em {x.subitem}: {x.text}
                            </li>
                          ))}
                        </ul>
                      )}
                      {g.note && <p className="mt-2 text-xs text-muted-foreground">{g.note}</p>}
                    </th>
                    <td className="p-3 text-right text-base font-medium tabular-nums">
                      {formatRate(g.rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Tabela resumida por item. O texto completo de cada subitem está na Tabela I do Código
            Tributário. Quando um serviço se encaixa em mais de uma alíquota, vale a maior, a não
            ser que o prestador separe a receita (art. 212).
          </p>
        </TaxSection>

        <TaxSection
          id="fixo"
          label="Tabela II"
          title="ISS fixo de autônomos"
          description="Para quem presta serviço com o próprio trabalho, sem empresa, ou para sociedades de profissionais. Valor por mês."
        >
          <div className="data-plain" role="region" aria-label="ISS fixo por mês" tabIndex={0}>
            <table className="w-full min-w-[480px] text-sm">
              <thead className="data-head text-left">
                <tr>
                  <th scope="col" className="p-3">
                    Quem
                  </th>
                  <th scope="col" className="p-3 text-right">
                    UFM por mês
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Em {UFM.year}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ISS_FIXED.map((f) => (
                  <tr key={f.group}>
                    <th scope="row" className="p-3 text-left font-normal">
                      {f.label}
                    </th>
                    <td className="p-3 text-right tabular-nums">{f.ufm}</td>
                    <td className="p-3 text-right tabular-nums">{reais(ufmToCents(f.ufm))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Autônomo com mais de um empregado ou sem inscrição no cadastro da Prefeitura é tratado
            como empresa e paga pela porcentagem (art. 207, § 2º). UFM de {UFM.year}: R${" "}
            {UFM.value.replace(".", ",")}.
          </p>
        </TaxSection>

        <TaxRevenue tax="iss" id="arrecadacao" />

        <p className="text-sm">
          <Link
            href="/projetos-de-lei?q=tribut"
            className="font-medium text-accent-strong underline"
          >
            Projetos na Câmara que mexem com impostos
          </Link>
        </p>

        <TaxSources sources={[TAX_SOURCES.codigo, TAX_SOURCES.lc13, TAX_SOURCES.ufm2026]} />
      </div>
    </>
  );
}
