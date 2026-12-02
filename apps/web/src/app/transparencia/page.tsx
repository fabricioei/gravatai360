import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Transparência financeira",
  description:
    "Receitas, despesas, servidores e dívida — diferenciando previsto, arrecadado, empenhado, liquidado e pago.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Transparência financeira"
      description="Receitas, despesas, servidores e dívida — diferenciando previsto, arrecadado, empenhado, liquidado e pago."
      phase={4}
      planned={[
        "Dashboards por exercício, mês, secretaria, função e fornecedor",
        "Tabela acessível para cada gráfico",
        "Exportação em CSV e JSON",
      ]}
      dependsOn={["SICONFI (Tesouro Nacional)", "Portal da Transparência municipal", "TCE-RS"]}
    />
  );
}
