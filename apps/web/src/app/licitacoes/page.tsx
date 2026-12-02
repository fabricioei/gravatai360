import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Licitações",
  description: "Editais, dispensas, inexigibilidades, pregões e concorrências.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Licitações"
      description="Editais, dispensas, inexigibilidades, pregões e concorrências."
      phase={4}
      planned={[
        "Página individual por licitação",
        "Indicadores de atenção com critérios públicos (não constituem prova de irregularidade)",
      ]}
      dependsOn={[
        "PNCP — Portal Nacional de Contratações Públicas",
        "Portal da Transparência municipal",
      ]}
    />
  );
}
