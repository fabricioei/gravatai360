import { prisma } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Segurança" };

export default async function SecurityAdmin() {
  await requirePermission("security.read", "/admin/seguranca");
  const events = await prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Eventos de segurança</h1>
      <p className="text-sm text-muted-foreground">IPs são armazenados apenas como hash.</p>
      <div
        className="overflow-x-auto rounded-2xl border border-border bg-surface"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Quando
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Tipo
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Usuário
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                IP (hash)
              </th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  Nenhum evento.
                </td>
              </tr>
            )}
            {events.map((e) => (
              <tr key={e.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.kind}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.userId?.slice(0, 8) ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.ipHash?.slice(0, 12) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
