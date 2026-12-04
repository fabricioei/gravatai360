import Link from "next/link";
import { requirePermission } from "@/lib/authz";
import { RescueAdminHeader } from "../ui";

export const metadata = { title: "Relatórios · Resgate Voluntário" };
export const dynamic = "force-dynamic";

const REPORTS = [
  {
    href: "/resgate-voluntario/relatorio",
    title: "Relatório consolidado da campanha (PDF)",
    text: "Números, assinaturas por bairro, situação da proposta, vereadores, compromissos, impacto e sugestões aprovadas. Abra e use “Salvar em PDF”. Só dados agregados: pode ser entregue a vereadores, Prefeitura e imprensa.",
  },
  {
    href: "/admin/resgate/assinaturas/exportar",
    title: "Assinaturas confirmadas (CSV)",
    text: "Planilha das assinaturas confirmadas: nome só de quem autorizou, bairro e data. Nunca inclui e-mail. Bairros com menos de 3 aparecem como “menos de 3”.",
  },
] as const;

export default async function Reports() {
  await requirePermission("content.publish", "/admin/resgate/relatorios");
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/relatorios"
        description="Relatórios para prestar contas da campanha. O download da planilha de assinaturas fica registrado na auditoria."
      />
      <ul className="divide-y divide-border border-y border-border">
        {REPORTS.map((r) => (
          <li key={r.href} className="space-y-1 py-5">
            <Link
              href={r.href}
              className="font-semibold underline underline-offset-2"
              prefetch={false}
            >
              {r.title}
            </Link>
            <p className="text-sm text-muted-foreground">{r.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
