import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Servidores",
  description: "Despesas com pessoal e quadro funcional, respeitando a LGPD.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Servidores"
      description="Despesas com pessoal e quadro funcional, respeitando a LGPD."
      phase={4}
      planned={["Indicadores agregados de pessoal"]}
      dependsOn={["Portal da Transparência municipal"]}
    />
  );
}
