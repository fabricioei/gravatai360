import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { IPTU_CALENDAR, ITBI, TAX_SOURCES, formatRate } from "@g360/shared";
import { IndexList } from "@/components/index-list";
import { PageHeader } from "@/components/page-header";
import { TaxSources, longDay } from "@/components/tax";

export const metadata: Metadata = {
  title: "Impostos e meu bolso",
  description:
    "IPTU, ISS e ITBI de Gravataí em linguagem simples: quem paga, quanto, quando vence e onde tirar a guia, com a lei de cada regra e simulador.",
};

const TAXES = [
  {
    href: "/impostos/iptu",
    name: "IPTU",
    who: "Quem tem casa, apartamento ou terreno",
    figure: "0,1% a 1,5%",
    figureLabel: "por ano, sobre o valor venal (2027)",
  },
  {
    href: "/impostos/iss",
    name: "ISS",
    who: "Quem presta serviço: empresas e autônomos",
    figure: "1% a 5%",
    figureLabel: "do preço do serviço",
  },
  {
    href: "/impostos/itbi",
    name: "ITBI",
    who: "Quem compra um imóvel",
    figure: formatRate(ITBI.rate),
    figureLabel: "do valor do imóvel, uma vez",
  },
];

export default function TaxesPage() {
  const cal = IPTU_CALENDAR;
  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="Impostos e meu bolso"
        description="Os três impostos que a Prefeitura de Gravataí cobra, explicados sem juridiquês. Cada regra vem com a lei de origem."
      />
      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        <section
          aria-label="Os impostos da cidade"
          className="relative isolate overflow-hidden rounded-[2rem] p-2 sm:p-3"
        >
          <div className="mesh -z-10" aria-hidden="true" />
          <ul className="grid grid-cols-1 gap-2 sm:gap-3 lg:grid-cols-3" data-stagger>
            {TAXES.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className="glass group flex h-full flex-col p-6 transition-transform duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-8 [@media(hover:hover)]:hover:-translate-y-0.5"
                >
                  <span className="flex items-center justify-between">
                    <span className="text-3xl font-semibold tracking-[-0.045em]">{t.name}</span>
                    <ArrowUpRight
                      className="size-5 text-muted-foreground transition-colors group-hover:text-accent-strong"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-2 text-muted-foreground">{t.who}</span>
                  <span className="figure mt-8 text-3xl sm:text-4xl">{t.figure}</span>
                  <span className="mt-1 text-sm text-muted-foreground">{t.figureLabel}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="iptu-prazo"
          className="grid grid-cols-1 gap-3 lg:grid-cols-[1.2fr_1fr]"
        >
          <div className="rounded-[1.75rem] bg-foreground p-6 text-background sm:p-10">
            <p className="label-mono opacity-70">IPTU {cal.fiscalYear}</p>
            <h2
              id="iptu-prazo"
              className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl"
            >
              10% de desconto na cota única até {longDay(cal.singlePayment.until)}
            </h2>
            <p className="mt-3 opacity-80">
              Ou {cal.installments.length} parcelas a partir de {longDay(cal.installments[0])}. Quem
              pagou em dia nos anos anteriores ganha até mais 10%.
            </p>
            <Link
              href="/impostos/simulador"
              className="press mt-6 inline-flex h-12 items-center rounded-full bg-background px-6 text-sm font-medium text-foreground"
            >
              Simular o meu IPTU
            </Link>
          </div>
          <div className="panel flex flex-col justify-center p-6 sm:p-10">
            <p className="text-lg font-semibold tracking-[-0.02em]">Vai comprar um imóvel?</p>
            <p className="mt-2 text-muted-foreground">
              Faça a conta do ITBI e veja se a primeira casa própria é isenta.
            </p>
            <Link
              href="/impostos/itbi#calculadora"
              className="mt-4 font-medium text-accent-strong underline underline-offset-4"
            >
              Calcular o ITBI
            </Link>
          </div>
        </section>

        <IndexList
          items={[
            {
              href: "/impostos/simulador",
              title: "Simulador de IPTU",
              text: "A conta com o valor venal do carnê, faixa por faixa, com os descontos.",
            },
            {
              href: "/impostos/itbi#calculadora",
              title: "Calculadora de ITBI",
              text: "Quanto custa o imposto na compra, com ou sem financiamento.",
            },
            {
              href: "/projetos-de-lei?q=tribut",
              title: "Projetos que mexem com impostos",
              text: "Propostas na Câmara que alteram tributos ou taxas.",
            },
            {
              href: "/transparencia/receitas",
              title: "Receitas da Prefeitura",
              text: "Quanto entra no caixa da cidade, de onde vem, com a fonte oficial.",
            },
          ]}
        />

        <TaxSources
          sources={[
            TAX_SOURCES.codigo,
            TAX_SOURCES.lc16,
            TAX_SOURCES.iptu2027,
            TAX_SOURCES.ufm2026,
          ]}
        />
      </div>
    </>
  );
}
