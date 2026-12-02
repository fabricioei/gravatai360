import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ReportForm } from "@/components/report-form";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = { title: "Registrar um problema", robots: { index: false } };

export default async function NewReportPage() {
  await requireUser("/meu-bairro/novo");
  return (
    <>
      <PageHeader
        eyebrow="Meu bairro"
        title="Registrar um problema"
        description="Conte o que está acontecendo e onde. Depois da moderação, o registro fica público e os vizinhos podem apoiar e comentar."
      />
      <div className="container-page py-8">
        <ReportForm />
      </div>
    </>
  );
}
