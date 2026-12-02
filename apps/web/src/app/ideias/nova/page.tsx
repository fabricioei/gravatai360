import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { IdeaForm } from "@/components/participation-forms";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = {
  title: "Enviar uma ideia",
  description: "Apresente uma proposta para Gravataí.",
};

export default async function NewIdeaPage() {
  await requireUser("/ideias/nova");
  return (
    <>
      <PageHeader
        eyebrow="Participação"
        title="Enviar uma ideia"
        description="Explique o problema e a sua proposta. Depois da moderação, a ideia fica pública e outras pessoas podem apoiar."
      />
      <div className="container-page py-8">
        <IdeaForm />
      </div>
    </>
  );
}
