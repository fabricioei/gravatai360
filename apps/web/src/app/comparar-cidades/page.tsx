import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Comparar cidades",
  description:
    "Gravataí ao lado de Cachoeirinha, Canoas, Portão, Novo Hamburgo, São Leopoldo e Viamão.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Dados"
      title="Comparar cidades"
      description="Gravataí ao lado de Cachoeirinha, Canoas, Portão, Novo Hamburgo, São Leopoldo e Viamão."
      phase={4}
      planned={[
        "Mesmos períodos e conceitos comparáveis",
        "Limitações explicadas (população, arrecadação, território)",
      ]}
      dependsOn={["IBGE", "SICONFI"]}
    />
  );
}
