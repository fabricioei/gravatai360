import type { Metadata } from "next";
import { formatDateTime, formatRelative } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceHealthBadge } from "@/components/source-health";
import { getSourcesStatus } from "@/lib/data";

export const metadata: Metadata = { title: "Status das integrações" };
export const dynamic = "force-dynamic";

export default async function StatusPage() {
  const sources = await getSourcesStatus().catch(() => null);
  return (
    <>
      <PageHeader
        eyebrow="Status"
        title="Status das integrações"
        description="Coleta contínua não significa atualização instantânea: dependemos da publicação nas fontes oficiais."
      />
      <div className="container-page py-8">
        {sources === null ? (
          <p
            role="alert"
            className="rounded-xl border border-danger/30 bg-danger/10 p-4 text-danger"
          >
            Não foi possível consultar o status agora.
          </p>
        ) : (
          <div
            className="overflow-x-auto rounded-2xl border border-border bg-surface"
            role="region"
            aria-label="Tabela com rolagem horizontal"
            tabIndex={0}
          >
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Situação de cada fonte de dados</caption>
              <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Fonte
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Situação
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Última consulta
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Última atualização efetiva
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Próxima execução
                  </th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => {
                  const next = s.jobs
                    .map((j) => j.nextRunAt)
                    .filter(Boolean)
                    .sort()[0];
                  return (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <th scope="row" className="px-4 py-3 font-medium">
                        {s.name}
                      </th>
                      <td className="px-4 py-3">
                        <SourceHealthBadge health={s.health} />
                      </td>
                      <td className="px-4 py-3">
                        {s.lastCheckedAt ? formatRelative(s.lastCheckedAt) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {s.lastChangeAt ? formatDateTime(s.lastChangeAt) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {next ? formatDateTime(next) : "Sem agendamento"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
