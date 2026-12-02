import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "IPTU",
  description: "Regras vigentes, histórico e alterações do IPTU em Gravataí.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Impostos"
      title="IPTU"
      description="Regras vigentes, histórico e alterações do IPTU em Gravataí."
      phase={4}
      planned={["Regras por exercício fiscal com base legal", "Histórico de arrecadação"]}
      dependsOn={["Legislação tributária municipal"]}
    />
  );
}
