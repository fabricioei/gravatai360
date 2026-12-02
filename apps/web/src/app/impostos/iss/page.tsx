import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "ISS",
  description: "Alíquotas, regras e arrecadação do ISS.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Impostos"
      title="ISS"
      description="Alíquotas, regras e arrecadação do ISS."
      phase={4}
      planned={["Alíquotas por atividade com base legal", "Histórico de arrecadação"]}
      dependsOn={["Legislação tributária municipal"]}
    />
  );
}
