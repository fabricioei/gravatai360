import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Vereadores",
  description:
    "Perfis permanentes de todos os vereadores, com projetos, presença, despesas e histórico de votação.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Política"
      title="Vereadores"
      description="Perfis permanentes de todos os vereadores, com projetos, presença, despesas e histórico de votação."
      phase={2}
      planned={[
        "Página individual de cada vereador",
        "Histórico de votação com filtros por assunto",
        "Canais institucionais com data de verificação",
        "Acompanhar vereador e receber notificações",
      ]}
      dependsOn={["Portal da Câmara Municipal de Gravataí", "Dados eleitorais públicos do TSE"]}
    />
  );
}
