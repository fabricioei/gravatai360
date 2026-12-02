import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Gastos públicos",
  description: "Empenhado, liquidado e pago, por órgão, função, programa e fornecedor.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Gastos públicos"
      description="Empenhado, liquidado e pago, por órgão, função, programa e fornecedor."
      phase={4}
      planned={[
        "Destaques: saúde, educação, publicidade, diárias, aluguéis, combustível, pessoal",
        "Exportação CSV/JSON",
      ]}
      dependsOn={["Portal da Transparência municipal", "SICONFI"]}
    />
  );
}
