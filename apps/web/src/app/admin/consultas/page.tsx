import Link from "next/link";
import { prisma } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { ConsultationForm } from "@/components/consultation-form";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Consultas públicas" };

export default async function ConsultationsAdmin() {
  await requirePermission("content.publish", "/admin/consultas");
  const rows = await prisma.publicConsultation.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { votes: true } } },
  });
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Consultas públicas</h1>
        <p className="text-sm text-muted-foreground">
          Consultas são consultivas. Escreva a descrição de forma neutra e cite as fontes; a criação
          fica registrada na auditoria.
        </p>
      </div>
      <ConsultationForm />
      <section className="space-y-3" aria-labelledby="criadas">
        <h2 id="criadas" className="text-xl font-semibold">
          Criadas
        </h2>
        {rows.length === 0 && <p className="text-muted-foreground">Nenhuma consulta criada.</p>}
        <ul className="space-y-2">
          {rows.map((c) => (
            <li key={c.id} className="rounded-2xl border border-border bg-surface p-3 text-sm">
              <Link
                href={`/consultas/${c.id}`}
                className="font-medium underline-offset-2 hover:underline"
              >
                {c.title}
              </Link>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(c.opensAt)} a {formatDateTime(c.closesAt)} · {c._count.votes}{" "}
                participações
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
