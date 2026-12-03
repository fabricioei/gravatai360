import Link from "next/link";
import { OPENAI_DEFAULT_MODEL } from "@g360/ai";
import { prisma } from "@g360/database";
import { SEARCH_KINDS } from "@g360/database/search";
import { embeddingCoverage } from "@g360/database/semantic";
import { requirePermission } from "@/lib/authz";
import { GRAVI_LIMITS, graviProvider } from "@/lib/gravi";
import { semanticConfig } from "@/lib/search";
import { summaryAiConfig, SUMMARY_DAILY_LIMIT } from "@/lib/summaries";

export const metadata = { title: "Uso da IA" };

const STATUS: Record<string, string> = {
  answered: "Respondidas e conferidas",
  insufficient: "Sem dados suficientes",
  unverified: "Barradas pelo verificador",
  refused: "Recusadas",
  error: "Erro do agente",
  limited: "Bloqueadas pelo limite",
  disabled: "IA desligada",
  summary_draft: "Rascunhos de resumo",
  summary_flagged: "Rascunhos com número a conferir",
  summary_error: "Erro ao gerar resumo",
};
const PROVIDER: Record<string, string> = {
  openbot: "OpenBot (webhook)",
  openai: "OpenAI",
  anthropic: "Anthropic",
};
const PERIODS = [
  ["24 horas", 1],
  ["7 dias", 7],
  ["30 dias", 30],
] as const;

const int = new Intl.NumberFormat("pt-BR");
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/** Só números agregados: as perguntas em si não aparecem aqui (podem ter dados pessoais). */
export default async function AiUsagePage() {
  await requirePermission("agents.read", "/admin/ia");
  const sem = semanticConfig();
  const provider = graviProvider();
  const [periods, coverage, summaries] = await Promise.all([
    Promise.all(
      PERIODS.map(async ([label, days]) => {
        const since = daysAgo(days);
        const [byStatus, totals] = await Promise.all([
          prisma.aiQuery.groupBy({
            by: ["status"],
            where: { createdAt: { gte: since } },
            _count: { _all: true },
          }),
          prisma.aiQuery.aggregate({
            where: { createdAt: { gte: since } },
            _sum: { inputTokens: true, outputTokens: true },
            _avg: { durationMs: true },
            _count: { _all: true },
          }),
        ]);
        return { label, byStatus, totals };
      }),
    ),
    sem
      ? embeddingCoverage(prisma, {
          model: sem.model,
          hideDemo: process.env.NODE_ENV === "production",
        }).catch(() => null)
      : Promise.resolve(null),
    prisma.plainSummary.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const statuses = [...new Set(periods.flatMap((p) => p.byStatus.map((s) => s.status)))].sort(
    (a, b) => Object.keys(STATUS).indexOf(a) - Object.keys(STATUS).indexOf(b),
  );
  const sumCount = (st: string) => summaries.find((s) => s.status === st)?._count._all ?? 0;

  return (
    <div className="space-y-10">
      <section className="space-y-3" aria-labelledby="ia">
        <h1 id="ia" className="text-2xl font-semibold tracking-tight">
          Uso da IA
        </h1>
        <p className="text-sm text-muted-foreground">
          Números agregados do Gravi, dos rascunhos de resumo e da busca por significado. As
          perguntas das pessoas não aparecem aqui. O registro de cada uso é apagado após 90 dias.
        </p>
        <dl className="grid gap-4 rounded-xl border border-border bg-surface p-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Gravi</dt>
            <dd className="font-medium">
              {provider ? PROVIDER[provider] : "Desligado"}
              {provider === "openai" && (
                <span className="block text-xs text-muted-foreground">
                  {process.env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL}
                </span>
              )}
              <span className="block text-xs text-muted-foreground">
                Limites: {GRAVI_LIMITS.perUserPerDay} por pessoa e {GRAVI_LIMITS.totalPerDay} no
                total por dia
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Busca por significado</dt>
            <dd className="font-medium">
              {sem ? "Ligada" : "Desligada (só busca textual)"}
              {sem && <span className="block text-xs text-muted-foreground">{sem.model}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Resumos em linguagem simples</dt>
            <dd className="font-medium">
              {summaryAiConfig() ? "Rascunhos ligados" : "Rascunhos desligados"}
              <span className="block text-xs text-muted-foreground">
                {sumCount("PUBLISHED")} publicados · {sumCount("AWAITING_REVIEW")} aguardando
                revisão · até {SUMMARY_DAILY_LIMIT} rascunhos por dia
              </span>
              <Link href="/admin/resumos" className="text-xs underline">
                Revisar resumos
              </Link>
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-4" aria-labelledby="uso">
        <h2 id="uso" className="text-xl font-semibold">
          Chamadas e tokens
        </h2>
        <div
          className="overflow-x-auto rounded-xl border border-border bg-surface"
          role="region"
          aria-label="Tabela de uso com rolagem horizontal"
          tabIndex={0}
        >
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Situação
                </th>
                {periods.map((p) => (
                  <th key={p.label} scope="col" className="px-4 py-3 text-right font-medium">
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {statuses.map((st) => (
                <tr key={st}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    {STATUS[st] ?? st}
                  </th>
                  {periods.map((p) => (
                    <td key={p.label} className="px-4 py-3 text-right tabular-nums">
                      {int.format(p.byStatus.find((s) => s.status === st)?._count._all ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="font-medium">
                <th scope="row" className="px-4 py-3">
                  Total de chamadas
                </th>
                {periods.map((p) => (
                  <td key={p.label} className="px-4 py-3 text-right tabular-nums">
                    {int.format(p.totals._count._all)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-normal">
                  Tokens de entrada
                </th>
                {periods.map((p) => (
                  <td key={p.label} className="px-4 py-3 text-right tabular-nums">
                    {int.format(p.totals._sum.inputTokens ?? 0)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-normal">
                  Tokens de saída
                </th>
                {periods.map((p) => (
                  <td key={p.label} className="px-4 py-3 text-right tabular-nums">
                    {int.format(p.totals._sum.outputTokens ?? 0)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-4 py-3 font-normal">
                  Tempo médio
                </th>
                {periods.map((p) => (
                  <td key={p.label} className="px-4 py-3 text-right tabular-nums">
                    {p.totals._avg.durationMs != null
                      ? `${(p.totals._avg.durationMs / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`
                      : "—"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          O custo em reais depende da tabela de preços do provedor; confira no painel da OpenAI. Os
          tokens da busca por significado aparecem no log do worker a cada indexação.
        </p>
      </section>

      {coverage && (
        <section className="space-y-4" aria-labelledby="indice">
          <h2 id="indice" className="text-xl font-semibold">
            Índice da busca por significado
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {coverage.map((c) => (
              <li key={c.kind} className="flex justify-between gap-3 p-4 text-sm">
                <span>{SEARCH_KINDS[c.kind]}</span>
                <span className="tabular-nums">
                  {int.format(c.indexed)} de {int.format(c.total)} indexados
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            O worker indexa o que falta a cada hora. Para indexar agora, rode{" "}
            <code>pnpm indexar</code> no servidor.
          </p>
        </section>
      )}
    </div>
  );
}
