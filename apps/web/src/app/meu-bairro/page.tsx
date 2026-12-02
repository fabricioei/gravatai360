import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = {
  title: "Meu bairro",
  description: "Mapa de Gravataí com escolas, unidades de saúde, obras e demandas.",
};

export default function Page() {
  return (
    <ComingSoon
      eyebrow="Cidade"
      title="Meu bairro"
      description="Mapa de Gravataí com escolas, unidades de saúde, obras e demandas."
      phase={5}
      planned={[
        "Mapa interativo",
        "Registro de problemas urbanos com localização aproximada",
        "Detecção de duplicidades e apoio a registros",
      ]}
      dependsOn={[
        "Limites oficiais dos bairros",
        "Cadastro de equipamentos públicos (INEP, CNES/DATASUS)",
      ]}
    />
  );
}
