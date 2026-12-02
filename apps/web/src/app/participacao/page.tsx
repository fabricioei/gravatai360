import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Participação",
  description: "Pergunte aos representantes, apresente ideias e opine sobre projetos.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Participação"
      title="Participação"
      description="Pergunte aos representantes, apresente ideias e opine sobre projetos."
      phase={5}
      planned={[
        "Central Minha Voz",
        "Banco de ideias populares",
        "Consultas consultivas sobre projetos",
        "Comentários moderados",
      ]}
      dependsOn={["Autenticação (pronta)", "Moderação humana configurada"]}
    />
  );
}
