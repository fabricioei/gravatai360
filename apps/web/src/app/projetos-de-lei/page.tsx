import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Projetos de lei",
  description:
    "Tramitação, votos e explicações em linguagem simples, sempre ligadas ao documento oficial.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Política"
      title="Projetos de lei"
      description="Tramitação, votos e explicações em linguagem simples, sempre ligadas ao documento oficial."
      phase={2}
      planned={[
        "Página por projeto com tramitação, emendas, pareceres e votos",
        "Explicação em linguagem simples com citações",
        "Manifestações consultivas",
      ]}
      dependsOn={["Portal da Câmara Municipal de Gravataí"]}
    />
  );
}
