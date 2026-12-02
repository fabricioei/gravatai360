import { prisma } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Auditoria" };

export default async function AuditPage() {
  await requirePermission("audit.read", "/admin/auditoria");
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { actor: { select: { name: true, email: true } } },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Trilha de auditoria</h1>
      <p className="text-sm text-muted-foreground">
        Registros somente de inserção: o banco impede alteração ou exclusão.
      </p>
      <div
        className="overflow-x-auto rounded-2xl border border-border bg-surface"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Quando
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Quem
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Ação
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Entidade
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Alteração
              </th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  Nenhum registro.
                </td>
              </tr>
            )}
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-border align-top last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                <td className="px-4 py-3">{l.actor?.name ?? "sistema"}</td>
                <td className="px-4 py-3 font-mono text-xs">{l.action}</td>
                <td className="px-4 py-3">
                  {l.entityType}
                  {l.entityId ? ` · ${l.entityId.slice(0, 12)}` : ""}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                  {l.before ? `antes: ${JSON.stringify(l.before)} ` : ""}
                  {l.after ? `depois: ${JSON.stringify(l.after)}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
