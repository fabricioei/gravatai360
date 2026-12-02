import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Dívida municipal",
  description: "Endividamento consolidado e evolução histórica.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Transparência"
      title="Dívida municipal"
      description="Endividamento consolidado e evolução histórica."
      phase={4}
      planned={["Dívida consolidada e serviço da dívida"]}
      dependsOn={["SICONFI (RGF)"]}
    />
  );
}
