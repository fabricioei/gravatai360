import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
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
    text: "Previsto e arrecadado por categoria. Em preparação a partir do RREO.",
    ready: false,
  },
  {
    href: "/transparencia/despesas",
    title: "Despesas",
    text: "Empenhado, liquidado e pago por função e órgão. Em preparação a partir do RREO.",
    ready: false,
  },
  {
    href: "/transparencia/servidores",
    title: "Servidores",
    text: "Quadro e folha, conforme o portal municipal. Aguarda validação da fonte.",
    ready: false,
  },
  {
    href: "/transparencia/dividas",
    title: "Dívida",
    text: "Endividamento e limites fiscais (RGF). Aguarda coletor.",
    ready: false,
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
      <div className="container-page py-8">
        <ul className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="group block h-full">
                <Card className="h-full space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{s.title}</span>
                    {s.ready ? (
                      <Badge tone="success">Disponível</Badge>
                    ) : (
                      <Badge>Em preparação</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{s.text}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
