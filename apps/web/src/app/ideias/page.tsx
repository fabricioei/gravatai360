import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Ideias populares",
  description: "Sugestões de moradores para leis, serviços e melhorias urbanas.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Participação"
      title="Ideias populares"
      description="Sugestões de moradores para leis, serviços e melhorias urbanas."
      phase={5}
      planned={[
        "Apoios, comentários e histórico de versões",
        "Assistente para estruturar a proposta",
      ]}
      dependsOn={["Equipe de moderação"]}
    />
  );
}
