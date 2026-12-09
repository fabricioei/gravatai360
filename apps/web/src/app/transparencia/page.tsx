import type { Metadata } from "next";
import { Badge } from "@g360/ui";
import { IndexList } from "@/components/index-list";
import { PageHeader } from "@/components/page-header";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("transparencia", {
  title: "Transparência financeira",
  description:
    "Licitações, contratos e execução orçamentária de Gravataí, com link para a fonte oficial de cada dado.",
});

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
    href: "/transparencia/pagamentos",
    title: "Quem recebe da Prefeitura",
    text: "Quanto cada empresa recebeu no ano: empenhado e pago, por secretaria.",
    ready: true,
  },
  {
    href: "/folha",
    title: "Folha de pagamento",
    text: "Quanto custa a folha por mês e quanto recebem prefeito, vereadores, CCs e professores.",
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
        <IndexList
          items={SECTIONS.map((s) => ({
            ...s,
            badge: s.ready ? undefined : <Badge>Em preparação</Badge>,
          }))}
        />
      </div>
    </>
  );
}
