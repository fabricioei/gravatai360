import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Contratos",
  description: "Contratos, aditivos, vigência e pagamentos.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Contratos"
      description="Contratos, aditivos, vigência e pagamentos."
      phase={4}
      planned={["Vínculo entre contrato, licitação, fornecedor e pagamentos"]}
      dependsOn={["PNCP", "Portal da Transparência municipal"]}
    />
  );
}
