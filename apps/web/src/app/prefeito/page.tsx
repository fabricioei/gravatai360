import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Prefeito",
  description:
    "Mandato, compromissos, decretos, leis sancionadas, vetos e obras — com fonte e evidência para cada item.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Política"
      title="Prefeito"
      description="Mandato, compromissos, decretos, leis sancionadas, vetos e obras — com fonte e evidência para cada item."
      phase={2}
      planned={[
        "Fotografia oficial, partido, período do mandato e vice",
        "Compromissos com fonte, prazo, custo e situação documentada",
        "Leis sancionadas, vetos e decretos",
        "Linha do tempo completa do mandato",
      ]}
      dependsOn={["Diário Oficial do Município", "Portal da Prefeitura de Gravataí"]}
    />
  );
}
