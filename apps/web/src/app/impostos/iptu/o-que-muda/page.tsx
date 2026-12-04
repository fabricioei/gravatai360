import type { Metadata } from "next";
import Link from "next/link";
import {
  IPTU_KINDS,
  IPTU_PLANTA_2027,
  IPTU_TRANSITION,
  TAX_SERVICES,
  TAX_SOURCES,
  UFM,
  estimateIptuChange,
  formatRate,
  ufmFractionToCents,
  ufmToCents,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Ext, QuickAnswers, TaxSection, TaxSources, reais } from "@/components/tax";

export const metadata: Metadata = {
  title: "IPTU 2027: o que muda com a nova planta de valores",
  description:
    "Gravataí aprovou uma nova planta de valores do IPTU, com alíquotas menores e aumento gradual até 2030. Veja o que muda, quem paga mais, quem paga menos e simule o seu.",
};

/** Os exemplos são números redondos, não imóveis reais: servem para mostrar a regra da transição. */
const EXAMPLES = [
  { title: "Casa cujo valor venal dobrou", old: 10_000_000n, novo: 20_000_000n },
  { title: "Casa cujo valor venal subiu 30%", old: 20_000_000n, novo: 26_000_000n },
  { title: "Casa cujo valor venal não mudou", old: 15_000_000n, novo: 15_000_000n },
];

const ufmReais = (ufm: number) => reais(ufmFractionToCents(ufm));

export default function IptuChangePage() {
  const p = IPTU_PLANTA_2027;
  const residencial = IPTU_KINDS[0]!;
  const examples = EXAMPLES.map((e) => ({
    ...e,
    c: estimateIptuChange("residencial", e.novo, e.old),
  }));

  return (
    <>
      <PageHeader
        eyebrow="IPTU 2027"
        title="O que muda no IPTU com a nova planta de valores"
        description="A Prefeitura refez o cálculo do valor dos imóveis da cidade, que vinha de 1997, e baixou as alíquotas. Para alguns o IPTU sobe, para outros cai. Quem vai pagar mais sobe aos poucos, até 2030."
      >
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/impostos/simulador"
            className="press inline-flex h-12 items-center rounded-full bg-foreground px-6 text-sm font-medium text-background"
          >
            Simular o meu IPTU 2027
          </Link>
          <a
            href={TAX_SOURCES.lc16.url}
            target="_blank"
            rel="noopener noreferrer"
            className="press inline-flex h-12 items-center rounded-full border border-border px-6 text-sm font-medium"
          >
            Ler a lei
          </a>
        </div>
      </PageHeader>

      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        <div className="stat-row" data-stagger>
          <div>
            <p className="text-sm text-muted-foreground">Planta de valores anterior</p>
            <p className="stat-value">de 1997</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Lei Municipal nº 1.203, agora revogada
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Maior alíquota de casa</p>
            <p className="stat-value">
              {formatRate(residencial.previous.at(-1)!.rate)} →{" "}
              {formatRate(residencial.brackets.at(-1)!.rate)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">todas as faixas baixaram</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Aumento, quando houver</p>
            <p className="stat-value">em 4 anos</p>
            <p className="mt-1 text-xs text-muted-foreground">25% por ano, de 2027 a 2030</p>
          </div>
        </div>

        <QuickAnswers
          id="entenda"
          rows={[
            {
              q: "O que mudou?",
              a: "Duas coisas, pela Lei Complementar nº 16, de 1º de dezembro de 2026. Primeiro, a planta genérica de valores, a tabela com o preço do metro quadrado do terreno em cada trecho de rua, foi refeita. A anterior era de 1997. Segundo, as alíquotas do IPTU baixaram em todas as faixas.",
            },
            {
              q: "Meu IPTU vai subir?",
              a: "Depende do imóvel. Onde o preço do terreno subiu muito na nova planta, o valor venal sobe e o imposto pode subir, mesmo com alíquota menor. Onde subiu pouco, a alíquota menor pode fazer o imposto cair. O simulador mostra o seu caso com o valor venal do carnê.",
            },
            {
              q: "Se subir, sobe de uma vez?",
              a: "Não. A lei manda cobrar só uma parte do aumento: 25% dele em 2027, 50% em 2028, 75% em 2029 e o valor cheio a partir de 2030 (art. 186-A). Se o novo imposto for menor que o antigo, a redução vale inteira já em 2027.",
            },
            {
              q: "Quando começa?",
              a: "No IPTU de 2027. A lei entrou em vigor na publicação e produz efeitos a partir de 1º de janeiro de 2027.",
            },
            {
              q: "E depois de 2030?",
              a: "Os preços do metro quadrado passam a ser revistos por decreto, pelo menos a cada 4 anos, com base em avaliação técnica de mercado. A primeira revisão só vale a partir de 2031. O decreto não pode mudar alíquotas, faixas, zonas nem isenções: isso continua dependendo de lei aprovada na Câmara (art. 181).",
            },
            {
              q: "Não concordo com o valor. E agora?",
              a: "Continua valendo o direito de contestar o lançamento e de pedir avaliação especial do imóvel quando o cálculo for injusto para o seu caso (arts. 186 e 186-A, § 5º).",
            },
          ]}
          footer="Respostas a partir da Lei Complementar nº 16/2026 e do Código Tributário (LC nº 09/2023). Não é opinião do portal."
        />

        <TaxSection
          id="transicao"
          label="Transição"
          title="Quem paga mais, paga aos poucos"
          description="Parte do aumento que entra no imposto a cada ano, quando o novo imposto é maior que o antigo."
        >
          <ol
            className="grid grid-cols-2 gap-2 rounded-[1.75rem] bg-muted p-2 sm:grid-cols-4 sm:p-3"
            data-stagger
          >
            {IPTU_TRANSITION.map((t) => (
              <li key={t.year} className="rounded-2xl bg-surface p-5 sm:p-6">
                <span className="label-mono text-muted-foreground">{t.year}</span>
                <span className="figure mt-2 block text-4xl">{formatRate(t.share)}</span>
                <span
                  className="mt-3 block h-1.5 overflow-hidden rounded-full bg-muted"
                  aria-hidden="true"
                >
                  <span
                    className="block h-full rounded-full bg-accent-strong"
                    style={{ width: `${Number(t.share) * 100}%` }}
                  />
                </span>
                <span className="mt-2 block text-xs text-muted-foreground">do aumento</span>
              </li>
            ))}
          </ol>
        </TaxSection>

        <TaxSection
          id="exemplos"
          label="Exemplos"
          title="Como a regra funciona"
          description="Três casas com números redondos, inventados só para mostrar a conta. Não são imóveis reais. Para o seu imóvel, use o simulador com os valores do carnê."
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {examples.map(({ title, old, novo, c }) => (
              <div
                key={title}
                className="rounded-[1.75rem] border border-border bg-surface p-6 sm:p-7"
              >
                <p className="pill">Exemplo</p>
                <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em]">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Valor venal: {reais(old)} → {reais(novo)}
                </p>
                <dl className="mt-5 divide-y divide-border text-sm">
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-muted-foreground">2026, regras antigas</dt>
                    <dd className="tabular-nums">{reais(c.reference!.taxCents)}</dd>
                  </div>
                  {c.years.map((y) => (
                    <div key={y.year} className="flex justify-between gap-4 py-2">
                      <dt>{y.year}</dt>
                      <dd className="font-medium tabular-nums">{reais(y.taxCents)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-xs text-muted-foreground">
                  {c.increaseCents > 0n
                    ? `O imposto cheio seria ${reais(c.integral.taxCents)}; o aumento de ${reais(c.increaseCents)} entra em 4 anos.`
                    : "Com a alíquota menor, o imposto cai já em 2027."}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Casa só residencial, sem descontos e sem a taxa de lixo, com as faixas convertidas pela
            UFM de {UFM.year}.
          </p>
        </TaxSection>

        <TaxSection
          id="aliquotas"
          label="Alíquotas"
          title="Antes e depois, faixa por faixa"
          description={`Cada parte do valor venal paga a alíquota da sua faixa. Faixas em reais pela UFM de ${UFM.year}.`}
        >
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {IPTU_KINDS.map((k) => (
              <div key={k.key} className="data-frame">
                <table className="w-full text-sm">
                  <caption className="px-5 pb-1 pt-5 text-left text-base font-semibold tracking-[-0.02em]">
                    {k.label}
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
                        2027
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {k.brackets.map((b, i) => {
                      const from = i === 0 ? 0 : k.brackets[i - 1]!.upToUfm!;
                      return (
                        <tr key={i}>
                          <td className="p-3">
                            {b.upToUfm === undefined
                              ? `acima de ${reais(ufmToCents(from))}`
                              : from === 0
                                ? `até ${reais(ufmToCents(b.upToUfm))}`
                                : `de ${reais(ufmToCents(from))} a ${reais(ufmToCents(b.upToUfm))}`}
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
        </TaxSection>

        <TaxSection
          id="planta"
          label="A nova planta"
          title="O preço do metro quadrado, rua por rua"
          description={`A nova Tabela XV tem ${p.trechos.toLocaleString("pt-BR")} linhas (cada lado de cada trecho de rua) em ${p.bairros} bairros e loteamentos. O preço é em UFM por metro quadrado de terreno.`}
        >
          <div className="stat-row">
            <div>
              <p className="text-sm text-muted-foreground">Menor preço do m²</p>
              <p className="stat-value">{ufmReais(p.minUfm)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.minUfm.toLocaleString("pt-BR")} UFM
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Preço do meio (mediana)</p>
              <p className="stat-value">{ufmReais(p.medianUfm)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.medianUfm.toLocaleString("pt-BR")} UFM
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Maior preço do m²</p>
              <p className="stat-value">{ufmReais(p.maxUfm)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.maxUfm.toLocaleString("pt-BR")} UFM
              </p>
            </div>
          </div>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Valores em reais pela UFM de {UFM.year}. O valor venal do terreno é esse preço vezes a
            área (corrigida pela profundidade); a construção soma o preço do m² pelo tipo e
            acabamento, que não mudou. Veja o{" "}
            <Link
              href="/impostos/iptu/planta"
              className="font-medium text-accent-strong underline underline-offset-4"
            >
              preço do m² na sua rua
            </Link>
            . O valor venal do seu imóvel já vem calculado no carnê e na{" "}
            <Ext href={TAX_SERVICES.guiasIptu}>guia do autoatendimento</Ext>.
          </p>
        </TaxSection>

        <div className="relative isolate overflow-hidden rounded-[2rem] p-2 sm:p-3">
          <div className="mesh -z-10" aria-hidden="true" />
          <div className="glass flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <p className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
              Quanto vai ser o seu IPTU em 2027?
            </p>
            <Link
              href="/impostos/simulador"
              className="press inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-foreground px-6 text-sm font-medium text-background"
            >
              Abrir o simulador
            </Link>
          </div>
        </div>

        <TaxSources sources={[TAX_SOURCES.lc16, TAX_SOURCES.codigo, TAX_SOURCES.ufm2026]} />
      </div>
    </>
  );
}
