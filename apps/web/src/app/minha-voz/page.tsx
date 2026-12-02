import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Minha Voz",
  description:
    "Comunicação estruturada entre moradores e representantes, com protocolo interno e acompanhamento.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Participação"
      title="Minha Voz"
      description="Comunicação estruturada entre moradores e representantes, com protocolo interno e acompanhamento."
      phase={5}
      planned={[
        "Perguntas a vereadores e órgãos",
        "Apoio a perguntas existentes (evita repetição)",
        "Registro de entrega e resposta",
      ]}
      dependsOn={["Perfis de representantes (Fase 2)", "Equipe de moderação"]}
    />
  );
}
