import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Gravi",
  description: "Assistente que responde perguntas sobre Gravataí com dados verificados e fontes.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Inteligência artificial"
      title="Gravi"
      description="Assistente que responde perguntas sobre Gravataí com dados verificados e fontes."
      phase={6}
      planned={[
        "Respostas com citações e período de referência",
        "Cálculos por funções determinísticas",
        "Proteção contra prompt injection",
      ]}
      dependsOn={["Documentos oficiais indexados (Fase 3)", "Chave de API do provedor de IA"]}
    />
  );
}
