import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@g360/ui";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Transparência financeira",
  description:
    "Licitações, contratos e execução orçamentária de Gravataí, com link para a fonte oficial de cada dado.",
};

const SECTIONS = [
  {
    href: "/licitacoes",
    title: "Licitações",
    text: "Pregões, concorrências, dispensas e inexigibilidades publicadas no PNCP.",
    ready: true,
  },
  {
    href: "/contratos",
    title: "Contratos",
    text: "Quem foi contratado, por quanto e até quando, com o fornecedor e a licitação de origem.",
    ready: true,
  },
  {
    href: "/transparencia/execucao-orcamentaria",
    title: "Execução orçamentária",
    text: "O relatório bimestral (RREO) entregue ao Tesouro Nacional, linha a linha, com download em CSV.",
    ready: true,
  },
  {
    href: "/transparencia/receitas",
    title: "Receitas",
    text: "Previsto e arrecadado por categoria, com o mesmo bimestre do ano anterior.",
    ready: true,
  },
  {
    href: "/transparencia/despesas",
    title: "Despesas",
    text: "Orçamento e execução por área (saúde, educação, administração…) e subárea.",
    ready: true,
  },
  {
    href: "/transparencia/servidores",
    title: "Servidores",
    text: "Gasto com pessoal e o limite da Lei de Responsabilidade Fiscal (RGF).",
    ready: true,
  },
  {
    href: "/transparencia/dividas",
    title: "Dívida",
    text: "Dívida consolidada, quanto ela pesa na receita e os limites fiscais (RGF).",
    ready: true,
  },
];

export default function TransparencyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Transparência"
        title="Transparência financeira"
        description="Para onde vai o dinheiro público de Gravataí. Cada número leva à fonte oficial, e diferenciamos previsto, empenhado, liquidado e pago."
      />
      <div className="container-page py-8 sm:py-12">
        <ul className="grid sm:grid-cols-2 sm:gap-x-10">
          {SECTIONS.map((s, i) => (
            <li key={s.href} className="border-b border-border">
              <Link
                href={s.href}
                className="group flex min-h-16 items-baseline gap-4 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:py-6"
              >
                <span className="label-mono w-6 shrink-0 text-muted-foreground" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 transition-transform duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1.5">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-xl font-medium tracking-[-0.02em] sm:text-2xl">
                      {s.title}
                    </span>
                    {!s.ready && <Badge>Em preparação</Badge>}
                  </span>
                  <span className="mt-1.5 block max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">
                    {s.text}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-5 shrink-0 self-center text-muted-foreground transition-[transform,color] duration-300 ease-[var(--ease-out)] group-hover:text-accent-strong [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
