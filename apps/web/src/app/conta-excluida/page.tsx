import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@g360/ui";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Conta excluída", robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <>
      <PageHeader
        eyebrow="Conta"
        title="Sua conta foi excluída"
        description="Seus dados pessoais foram apagados. O que já estava publicado aparece como “Conta excluída”."
      />
      <div className="container-page py-8">
        <Button asChild variant="outline">
          <Link href="/">Voltar ao início</Link>
        </Button>
      </div>
    </>
  );
}
