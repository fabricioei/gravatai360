import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CorrectionForm } from "@/components/correction-form";

export const metadata: Metadata = { title: "Solicitar correção" };

export default function CorrectionsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Correções"
        title="Encontrou um erro?"
        description="Pedidos de correção são analisados pela equipe editorial. Correções aceitas ficam registradas no histórico do item, sem apagar a versão anterior."
      />
      <div className="container-page py-8">
        <CorrectionForm />
      </div>
    </>
  );
}
