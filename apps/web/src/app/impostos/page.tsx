import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Impostos e meu bolso",
  description:
    "Central de alterações tributárias: IPTU, ISS, ITBI, taxas, isenções e regras de transição.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Impostos"
      title="Impostos e meu bolso"
      description="Central de alterações tributárias: IPTU, ISS, ITBI, taxas, isenções e regras de transição."
      phase={4}
      planned={[
        "Monitoramento de mudanças de alíquotas e base de cálculo",
        "Simulador de IPTU versionado por exercício, com base legal",
        "Séries históricas de arrecadação",
        "Alertas de mudanças tributárias",
      ]}
      dependsOn={[
        "Código Tributário Municipal e leis vigentes",
        "Dados de arrecadação (SICONFI / portal da transparência)",
      ]}
    />
  );
}
