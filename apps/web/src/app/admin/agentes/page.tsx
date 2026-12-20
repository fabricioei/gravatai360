import { prisma } from "@g360/database";
import { Badge, Button } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { setJobEnabled, setJobPaused } from "../actions";

export const metadata = { title: "Agentes e filas" };

const AGENTS = [
  ["legislativo", "Legislativo", "Projetos, leis, votações, atas, pautas, emendas e sessões"],
  ["executivo", "Executivo", "Decretos, atos oficiais, nomeações, programas e comunicados"],
  ["financeiro", "Financeiro", "Receitas, despesas, pagamentos, orçamento e dívida"],
  ["tributario", "Tributário", "Impostos, alíquotas, taxas e legislação tributária"],
  ["licitacoes", "Licitações", "Editais, contratos, fornecedores, aditivos e pagamentos"],
  ["obras", "Obras", "Anúncios, contratos, prazos e execução"],
  ["comunicacao", "Comunicação", "Canais institucionais públicos"],
  ["editorial", "Editorial", "Resumos em linguagem simples (com revisão humana)"],
  ["verificador", "Verificador", "Fontes, datas, valores, cálculos e duplicidades"],
  ["participacao", "Participação", "Duplicidades em perguntas e propostas; apoio à moderação"],
  ["infraestrutura", "Infraestrutura", "Disponibilidade, filas, erros e backups"],
] as const;

const AGENT_LABEL: Record<string, string> = Object.fromEntries(AGENTS.map(([k, l]) => [k, l]));

const RUN_STATUS: Record<string, string> = {
  QUEUED: "na fila",
  RUNNING: "em andamento",
  SUCCEEDED: "concluída",
  PARTIAL: "concluída com avisos",
  FAILED: "falhou",
  CANCELLED: "cancelada",
};

/** O worker antigo gravava só "fetch failed" (o Node esconde a causa). Explica em português. */
function explainError(error: string) {
  if (error.trim() === "fetch failed") {
    return "Falha de rede: o servidor não conseguiu conectar à fonte (sem detalhe da causa).";
  }
  return error.slice(0, 240);
}

function nowMs() {
  return Date.now();
}

export default async function AgentsPage() {
  const viewer = await requirePermission("agents.read", "/admin/agentes");
  const canOperate = viewer.roles.some((r) => ["SUPERADMIN", "ADMIN"].includes(r));
  const jobs = await prisma.collectionJob.findMany({
    include: {
      source: { select: { name: true } },
      runs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          logs: { where: { level: "warn" }, orderBy: { createdAt: "asc" }, take: 1 },
          _count: { select: { logs: { where: { level: "warn" } } } },
        },
      },
    },
    orderBy: [{ agent: "asc" }, { name: "asc" }],
  });
  const now = nowMs();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Agentes e filas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Os agentes rodam no worker permanente (BullMQ + Redis). Cada tarefa nasce desligada: ligue
          depois de validar a coleta de teste no VPS (comando <code>pnpm coletar</code>). O worker
          aplica as mudanças em até alguns minutos.
        </p>
      </div>
      <div
        className="data-frame"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="data-head">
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
                    {AGENT_LABEL[j.agent] ?? j.agent}{" "}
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
                    {run
                      ? `${formatDateTime(run.createdAt)} · ${RUN_STATUS[run.status] ?? run.status}`
                      : "—"}
                    {run?.status === "FAILED" && run.error && (
                      <span className="mt-1 block max-w-xs text-xs break-words text-danger">
                        {explainError(run.error)}
                      </span>
                    )}
                    {run?.status === "PARTIAL" && run.logs[0] && (
                      <span className="mt-1 block max-w-xs text-xs break-words text-muted-foreground">
                        {run.logs[0].message.slice(0, 240)}
                        {run._count.logs > 1 && ` (e mais ${run._count.logs - 1} aviso(s))`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {!j.enabled || j.paused || !j.nextRunAt ? (
                      "—"
                    ) : j.nextRunAt.getTime() < now ? (
                      <>
                        {formatDateTime(j.nextRunAt)}
                        <span className="block text-xs text-muted-foreground">
                          atrasada: roda no próximo ciclo do worker
                        </span>
                      </>
                    ) : (
                      formatDateTime(j.nextRunAt)
                    )}
                  </td>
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
          {AGENTS.map(([k, label, d]) => (
            <li key={k} className="rounded-xl border border-border bg-surface p-3 text-sm">
              <span className="font-medium">{label}</span>
              <span className="block text-muted-foreground">{d}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
