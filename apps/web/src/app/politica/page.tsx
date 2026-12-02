import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Prefeito, vereadores e Câmara",
  description:
    "Acompanhe o trabalho do prefeito e dos vereadores com os mesmos critérios de transparência para todos.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Política"
      title="Prefeito, vereadores e Câmara"
      description="Acompanhe o trabalho do prefeito e dos vereadores com os mesmos critérios de transparência para todos."
      phase={2}
      planned={[
        "Perfil do prefeito e linha do tempo do mandato",
        "Perfis permanentes de todos os vereadores",
        "Histórico de votação com documento oficial",
        "Canais de contato institucionais verificados",
      ]}
      dependsOn={[
        "Coleta de dados da Câmara Municipal de Gravataí",
        "Verificação de fontes oficiais (fotos, biografias, contatos)",
      ]}
    />
  );
}
