import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Simulador de IPTU",
  description: "Estimativa transparente com fórmula, premissas, limitações e base legal.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Impostos"
      title="Simulador de IPTU"
      description="Estimativa transparente com fórmula, premissas, limitações e base legal."
      phase={4}
      planned={[
        "Motor de cálculo versionado por exercício",
        "Valor anterior × estimado, diferença em R$ e %",
        "Cenários explicitamente hipotéticos quando faltarem dados",
      ]}
      dependsOn={["Planta genérica de valores e alíquotas vigentes, validadas por revisão humana"]}
    />
  );
}
