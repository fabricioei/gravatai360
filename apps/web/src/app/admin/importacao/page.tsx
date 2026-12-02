import { prisma } from "@g360/database";
import { MANUAL_IMPORT_SOURCE_SLUG } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { AdminImportForm } from "@/components/admin-import-form";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Importação manual" };

export default async function ImportPage() {
  await requirePermission("content.edit", "/admin/importacao");
  const recent = await prisma.auditLog.findMany({
    where: { action: "legislative.import" },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: { actor: { select: { name: true } } },
  });
  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Importação manual auditável</h1>
        <p className="text-muted-foreground">
          Para fontes sem API: vereadores, mandatos, contatos, projetos, sessões, presenças e votos.
          Cada item precisa apontar para a página oficial (https) de onde foi conferido. O formato
          está descrito em <code>docs/IMPORTACAO.md</code> no repositório.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Reenviar o mesmo arquivo não duplica nada; o que não estiver no arquivo não é apagado.
          </li>
          <li>
            Registros novos entram como “Aguardando revisão humana” e só aparecem depois de
            publicados.
          </li>
          <li>Representante ou projeto publicado que for alterado volta para revisão.</li>
          <li>
            O arquivo aplicado fica guardado (fonte “{MANUAL_IMPORT_SOURCE_SLUG}”) com hash e autor.
          </li>
        </ul>
      </div>
      <AdminImportForm />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Últimas importações aplicadas</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma importação aplicada ainda.</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
            {recent.map((r) => {
              const after = r.after as { source?: { description?: string; url?: string } } | null;
              return (
                <li key={r.id} className="p-3">
                  <span className="font-medium">{after?.source?.description ?? "Importação"}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDateTime(r.createdAt)} · {r.actor?.name ?? "sistema"} · hash{" "}
                    {r.entityId?.slice(0, 12)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
