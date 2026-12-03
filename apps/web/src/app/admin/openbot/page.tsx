import Link from "next/link";
import { prisma } from "@g360/database";
import { SUBMISSION_STATUS, type SubmissionStatus } from "@g360/database/agent-inbox";
import { SUBMISSION_TOPICS, type SubmissionTopic } from "@g360/ai";
import { Badge, Button, Input, Label } from "@g360/ui";
import { formatDateTime, formatDay, hasPermission } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { SITE } from "@/lib/site";
import { SourceLink } from "@/components/legislative";
import { closeSuggestion, reviewNote, withdrawPublishedNote } from "@/app/admin/openbot-actions";

export const metadata = { title: "OpenBot: notas e sugestões" };

const area =
  "w-full rounded-xl border border-border bg-surface p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const REFERENCE: Record<string, string> = {
  projeto: "Projeto",
  sessao: "Sessão",
  lei: "Lei",
  decreto: "Decreto",
  licitacao: "Licitação",
  contrato: "Contrato",
  outro: "Outro registro",
};

const lastDay = () => new Date(Date.now() - 86_400_000);

type Row = Awaited<ReturnType<typeof prisma.agentSubmission.findMany>>[number];

function Meta({ s }: { s: Row }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Badge tone="info">{SUBMISSION_TOPICS[s.topic as SubmissionTopic] ?? s.topic}</Badge>
      <Badge tone={s.sourceKind === "official" ? "success" : "neutral"}>
        {s.sourceKind === "official" ? "Fonte oficial" : "Imprensa"}
      </Badge>
      <span>
        Fato de {formatDay(s.occurredAt)} · agente {s.agent} · recebido em{" "}
        {formatDateTime(s.createdAt)}
      </span>
    </div>
  );
}

function Excerpts({ s }: { s: Row }) {
  return (
    <div className="space-y-1 text-sm">
      <p>
        <span className="text-muted-foreground">Fonte: </span>
        {s.sourceName} · <SourceLink href={s.sourceUrl} label="Abrir a fonte" />
      </p>
      <details>
        <summary className="cursor-pointer">Trechos da fonte enviados pelo agente</summary>
        <ul className="mt-2 space-y-2">
          {s.excerpts.map((e, i) => (
            <li key={i} className="whitespace-pre-wrap rounded-lg bg-muted p-3">
              {e}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted-foreground">
          Os trechos servem só para conferir números; não são publicados. Confira sempre na fonte.
        </p>
      </details>
    </div>
  );
}

export default async function OpenbotAdmin({
  searchParams,
}: {
  searchParams: Promise<{ problema?: string; item?: string }>;
}) {
  const sp = await searchParams;
  const problem = sp.problema?.slice(0, 600);
  const viewer = await requirePermission("content.edit", "/admin/openbot");
  const canPublish = hasPermission(viewer.roles, "content.publish");
  const m = await getMunicipality();
  if (!m) return <p>Município não cadastrado. Rode o seed do banco.</p>;
  const on = (process.env.OPENBOT_INBOX_TOKEN ?? "").length >= 32;
  const [notes, suggestions, published, closed, today] = await Promise.all([
    prisma.agentSubmission.findMany({
      where: { municipalityId: m.id, status: "pending", type: "note" },
      orderBy: { occurredAt: "desc" },
      take: 40,
    }),
    prisma.agentSubmission.findMany({
      where: { municipalityId: m.id, status: "pending", type: "suggestion" },
      orderBy: { createdAt: "asc" },
      take: 40,
    }),
    prisma.agentSubmission.findMany({
      where: { municipalityId: m.id, status: "published" },
      orderBy: { reviewedAt: "desc" },
      take: 20,
    }),
    prisma.agentSubmission.findMany({
      where: { municipalityId: m.id, status: { in: ["resolved", "rejected", "withdrawn"] } },
      orderBy: { reviewedAt: "desc" },
      take: 15,
    }),
    prisma.agentSubmission.count({
      where: { createdAt: { gte: lastDay() } },
    }),
  ]);

  return (
    <div className="space-y-10">
      <section className="space-y-3" aria-labelledby="openbot">
        <h1 id="openbot" className="page-title">
          OpenBot: notas e sugestões
        </h1>
        <p className="text-sm text-muted-foreground">
          Os agentes do OpenBot pesquisam o que acontece em Gravataí e enviam notas para “Acontece
          em Gravataí” e sugestões de atualização de registros. Na entrada, o verificador já recusou
          itens sem fonte, com número que não está na fonte ou com texto copiado. Nada aparece no
          site antes de uma pessoa revisar aqui.
        </p>
        <p className="text-sm">
          {on ? (
            <>
              Entrada ligada em <code>{SITE.url}/api/openbot/envios</code> · {today} itens recebidos
              nas últimas 24 horas.
            </>
          ) : (
            <>
              Entrada desligada: defina <code>OPENBOT_INBOX_TOKEN</code> (32+ caracteres) no .env do
              servidor. Ver docs/OPENBOT-ATUALIZACOES.md.
            </>
          )}
        </p>
      </section>

      <section className="space-y-4" aria-labelledby="notas">
        <h2 id="notas" className="section-title">
          Notas aguardando revisão ({notes.length})
        </h2>
        {notes.length === 0 && <p className="text-muted-foreground">Nenhuma nota pendente.</p>}
        <ul className="space-y-4">
          {notes.map((s) => (
            <li
              key={s.id}
              id={`nota-${s.id}`}
              className="scroll-mt-24 space-y-3 rounded-3xl border border-border bg-surface p-5"
            >
              <Meta s={s} />
              <Excerpts s={s} />
              {problem && sp.item === s.id && (
                <p role="alert" className="text-sm text-danger">
                  {problem}
                </p>
              )}
              <form action={reviewNote} className="space-y-2">
                <input type="hidden" name="id" value={s.id} />
                <Label htmlFor={`titulo-${s.id}`}>Título</Label>
                <Input
                  id={`titulo-${s.id}`}
                  name="title"
                  defaultValue={s.title}
                  minLength={10}
                  maxLength={140}
                  required
                />
                <Label htmlFor={`resumo-${s.id}`}>
                  Resumo (texto próprio, até 1.200 caracteres)
                </Label>
                <textarea
                  id={`resumo-${s.id}`}
                  name="summary"
                  rows={5}
                  minLength={40}
                  maxLength={1200}
                  required
                  defaultValue={s.summary}
                  className={area}
                />
                <Label htmlFor={`obs-${s.id}`}>Observação (se recusar)</Label>
                <Input id={`obs-${s.id}`} name="note" maxLength={500} />
                <div className="flex flex-wrap gap-2">
                  {canPublish && (
                    <Button type="submit" size="sm" name="decision" value="publish">
                      Publicar<span className="sr-only"> nota {s.title}</span>
                    </Button>
                  )}
                  <Button type="submit" size="sm" variant="ghost" name="decision" value="reject">
                    Recusar<span className="sr-only"> nota {s.title}</span>
                  </Button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="sugestoes">
        <h2 id="sugestoes" className="section-title">
          Sugestões de atualização ({suggestions.length})
        </h2>
        <p className="text-sm text-muted-foreground">
          O agente aponta algo que mudou numa fonte oficial (um projeto votado, uma lei publicada,
          uma sessão nova). Confira na fonte, faça a mudança pela{" "}
          <Link href="/admin/importacao" className="underline">
            importação manual
          </Link>{" "}
          ou pelas telas do painel, e marque como tratada.
        </p>
        {suggestions.length === 0 && (
          <p className="text-muted-foreground">Nenhuma sugestão pendente.</p>
        )}
        <ul className="space-y-4">
          {suggestions.map((s) => {
            const ref = s.reference as { tipo?: string; numero?: string; ano?: number } | null;
            return (
              <li key={s.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
                <Meta s={s} />
                <h3 className="font-semibold">{s.title}</h3>
                {ref?.tipo && (
                  <p className="text-sm">
                    <span className="text-muted-foreground">Registro: </span>
                    {REFERENCE[ref.tipo] ?? ref.tipo}
                    {ref.numero ? ` nº ${ref.numero}` : ""}
                    {ref.ano ? `/${ref.ano}` : ""}
                  </p>
                )}
                <p className="text-sm">
                  <span className="text-muted-foreground">O que mudar: </span>
                  {s.suggestion}
                </p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{s.summary}</p>
                <Excerpts s={s} />
                <form action={closeSuggestion} className="space-y-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Label htmlFor={`obs-${s.id}`}>Observação</Label>
                  <Input id={`obs-${s.id}`} name="note" maxLength={500} />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="sm" name="decision" value="resolved">
                      Marcar como tratada<span className="sr-only"> {s.title}</span>
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="ghost"
                      name="decision"
                      value="rejected"
                    >
                      Recusar<span className="sr-only"> {s.title}</span>
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="publicadas">
        <h2 id="publicadas" className="section-title">
          Notas publicadas recentes
        </h2>
        {published.length === 0 && <p className="text-muted-foreground">Nenhuma nota publicada.</p>}
        <ul className="row-list">
          {published.map((s) => (
            <li key={s.id} className="space-y-2 p-4">
              <Meta s={s} />
              <p className="font-medium">{s.title}</p>
              <p className="whitespace-pre-line text-sm">{s.summary}</p>
              {canPublish && (
                <form action={withdrawPublishedNote} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Input
                    name="note"
                    maxLength={500}
                    placeholder="Motivo (opcional)"
                    aria-label={`Motivo para retirar ${s.title}`}
                    className="h-9 max-w-xs text-sm"
                  />
                  <Button type="submit" size="sm" variant="ghost">
                    Retirar do site<span className="sr-only"> nota {s.title}</span>
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>

      {closed.length > 0 && (
        <section className="space-y-4" aria-labelledby="historico">
          <h2 id="historico" className="section-title">
            Revisados recentemente
          </h2>
          <ul className="row-list">
            {closed.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-baseline justify-between gap-2 p-4 text-sm"
              >
                <span className="min-w-0">
                  {s.title}
                  {s.reviewNote && (
                    <span className="block text-xs text-muted-foreground">{s.reviewNote}</span>
                  )}
                </span>
                <Badge>{SUBMISSION_STATUS[s.status as SubmissionStatus] ?? s.status}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
