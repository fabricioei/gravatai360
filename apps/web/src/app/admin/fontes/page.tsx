import { formatDateTime } from "@g360/shared";
import { SourceHealthBadge } from "@/components/source-health";
import { getSourcesStatus } from "@/lib/data";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Fontes e integrações" };

export default async function AdminSources() {
  await requirePermission("sources.read", "/admin/fontes");
  const sources = await getSourcesStatus();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Fontes e integrações</h1>
      <p className="text-sm text-muted-foreground">
        Situação de cada fonte. Integrações são validadas na Fase 3; até lá, todas aparecem como
        “Não configurada”.
      </p>
      <div
        className="overflow-x-auto rounded-2xl border border-border bg-surface"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Fonte
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Tipo
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Situação
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Agentes
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Última consulta
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Último sucesso
              </th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0">
                <th scope="row" className="px-4 py-3 font-medium">
                  {s.name}
                  <span className="block text-xs font-normal text-muted-foreground">{s.slug}</span>
                </th>
                <td className="px-4 py-3">{s.kind}</td>
                <td className="px-4 py-3">
                  <SourceHealthBadge health={s.health} />
                </td>
                <td className="px-4 py-3">{s.jobs.length}</td>
                <td className="px-4 py-3">
                  {s.lastCheckedAt ? formatDateTime(s.lastCheckedAt) : "—"}
                </td>
                <td className="px-4 py-3">
                  {s.lastSuccessAt ? formatDateTime(s.lastSuccessAt) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
