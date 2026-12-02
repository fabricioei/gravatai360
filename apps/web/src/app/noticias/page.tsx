import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Central de notícias",
  description:
    "Resumos próprios com fonte e link original, separando notícias, documentos oficiais e análises.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Notícias"
      title="Central de notícias"
      description="Resumos próprios com fonte e link original, separando notícias, documentos oficiais e análises."
      phase={5}
      planned={[
        "Últimas atualizações",
        "Alterações legislativas e tributárias",
        "Audiências e consultas",
      ]}
      dependsOn={["Fontes oficiais validadas", "Revisão editorial humana"]}
    />
  );
}
