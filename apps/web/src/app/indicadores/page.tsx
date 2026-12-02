import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Indicadores",
  description: "Séries históricas de população, finanças, saúde, educação, empregos e saneamento.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Dados"
      title="Indicadores"
      description="Séries históricas de população, finanças, saúde, educação, empregos e saneamento."
      phase={4}
      planned={[
        "Indicadores com período, fonte e metodologia",
        "Comparação nominal e corrigida pela inflação",
      ]}
      dependsOn={["IBGE", "SICONFI", "DATASUS", "INEP"]}
    />
  );
}
