import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Minha ideia",
  description: "Apresente uma sugestão para Gravataí.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Participação"
      title="Minha ideia"
      description="Apresente uma sugestão para Gravataí."
      phase={5}
      planned={[
        "Formulário guiado: problema, justificativa, solução, beneficiários, custos e competência",
      ]}
      dependsOn={["Equipe de moderação"]}
    />
  );
}
