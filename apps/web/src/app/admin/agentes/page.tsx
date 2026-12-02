import { prisma } from "@g360/database";
import { Badge, Button } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { setJobEnabled, setJobPaused } from "../actions";

export const metadata = { title: "Agentes e filas" };

const AGENTS = [
  ["legislativo", "Projetos, leis, votações, atas, pautas, emendas e sessões"],
  ["executivo", "Decretos, atos oficiais, nomeações, programas e comunicados"],
  ["financeiro", "Receitas, despesas, pagamentos, orçamento e dívida"],
  ["tributario", "Impostos, alíquotas, taxas e legislação tributária"],
  ["licitacoes", "Editais, contratos, fornecedores, aditivos e pagamentos"],
  ["obras", "Anúncios, contratos, prazos e execução"],
  ["comunicacao", "Canais institucionais públicos"],
  ["editorial", "Resumos em linguagem simples (com revisão humana)"],
  ["verificador", "Fontes, datas, valores, cálculos e duplicidades"],
  ["participacao", "Duplicidades em perguntas e propostas; apoio à moderação"],
  ["infraestrutura", "Disponibilidade, filas, erros e backups"],
] as const;

export default async function AgentsPage() {
  const viewer = await requirePermission("agents.read", "/admin/agentes");
  const canOperate = viewer.roles.some((r) => ["SUPERADMIN", "ADMIN"].includes(r));
  const jobs = await prisma.collectionJob.findMany({
    include: {
      source: { select: { name: true } },
      runs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: [{ agent: "asc" }, { name: "asc" }],
  });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agentes e filas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Os agentes rodam no worker permanente (BullMQ + Redis). Cada tarefa nasce desligada: ligue
          depois de validar a coleta de teste no VPS (comando <code>pnpm coletar</code>). O worker
          aplica as mudanças em até alguns minutos.
        </p>
      </div>
      <div
        className="overflow-x-auto rounded-2xl border border-border bg-surface"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Agente / tarefa
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Fonte
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Situação
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Última execução
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Próxima
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Registros
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Ação
              </th>
            </tr>
          </thead>
          <tbody>
            {jobs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                  Nenhuma tarefa de coleta configurada ainda.
                </td>
              </tr>
            )}
            {jobs.map((j) => {
              const run = j.runs[0];
              return (
                <tr key={j.id} className="border-b border-border last:border-0">
                  <th scope="row" className="px-4 py-3 font-medium">
                    {j.agent}{" "}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {j.name}
                    </span>
                  </th>
                  <td className="px-4 py-3">{j.source.name}</td>
                  <td className="px-4 py-3">
                    {!j.enabled ? (
                      <Badge>Desabilitado</Badge>
                    ) : j.paused ? (
                      <Badge tone="warning">Pausado</Badge>
                    ) : (
                      <Badge tone="success">Ativo</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {run ? `${formatDateTime(run.createdAt)} · ${run.status}` : "—"}
                    {run?.error && (
                      <span className="mt-1 block max-w-xs text-xs break-words text-danger">
                        {run.error.slice(0, 200)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{j.nextRunAt ? formatDateTime(j.nextRunAt) : "—"}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {run ? `${run.itemsCreated} novos / ${run.itemsUpdated} atualizados` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {canOperate && (
                      <div className="flex flex-wrap gap-2">
                        <form action={setJobEnabled}>
                          <input type="hidden" name="jobId" value={j.id} />
                          <input type="hidden" name="enabled" value={String(!j.enabled)} />
                          <Button size="sm" variant="outline" type="submit">
                            {j.enabled ? "Desligar" : "Ligar"}
                            <span className="sr-only"> {j.name}</span>
                          </Button>
                        </form>
                        {j.enabled && (
                          <form action={setJobPaused}>
                            <input type="hidden" name="jobId" value={j.id} />
                            <input type="hidden" name="paused" value={String(!j.paused)} />
                            <Button size="sm" variant="outline" type="submit">
                              {j.paused ? "Retomar" : "Pausar"}
                              <span className="sr-only"> {j.name}</span>
                            </Button>
                          </form>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section>
        <h2 className="text-lg font-semibold">Agentes previstos</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {AGENTS.map(([k, d]) => (
            <li key={k} className="rounded-xl border border-border bg-surface p-3 text-sm">
              <span className="font-medium capitalize">{k}</span>
              <span className="block text-muted-foreground">{d}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
