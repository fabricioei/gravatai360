import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Legislação",
  description: "Leis e decretos municipais, com vigência e histórico de versões.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Política"
      title="Legislação"
      description="Leis e decretos municipais, com vigência e histórico de versões."
      phase={3}
      planned={[
        "Leis e decretos com vigência",
        "Diferença entre projeto, lei publicada e lei vigente",
      ]}
      dependsOn={["Diário Oficial do Município", "Portal da Câmara"]}
    />
  );
}
