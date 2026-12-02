import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Receitas",
  description: "Previsto e arrecadado, por categoria e fonte.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Receitas"
      description="Previsto e arrecadado, por categoria e fonte."
      phase={4}
      planned={["Série mensal e anual", "Sem dupla contagem de transferências"]}
      dependsOn={["SICONFI", "Portal da Transparência municipal"]}
    />
  );
}
