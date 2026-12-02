import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Obras públicas",
  description: "Mapa das obras com contrato, valores, prazos e situação documentada.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Cidade"
      title="Obras públicas"
      description="Mapa das obras com contrato, valores, prazos e situação documentada."
      phase={4}
      planned={["Mapa interativo", "Relação com contratos e pagamentos", "Acompanhar obra"]}
      dependsOn={["Portal da Prefeitura", "PNCP"]}
    />
  );
}
