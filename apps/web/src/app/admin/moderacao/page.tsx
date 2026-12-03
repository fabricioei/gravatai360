import Link from "next/link";
import { prisma } from "@g360/database";
import { Badge, Button, Input, Label } from "@g360/ui";
import {
  IDEA_STATUS,
  QUESTION_STATUS,
  REPORT_CATEGORY,
  REPORT_STATUS,
  formatDateTime,
  opinionTopicLabel,
} from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import {
  decideModeration,
  registerDelivery,
  registerResponse,
  setIdeaStatus,
  setReportStatus,
} from "@/app/admin/moderacao-actions";

export const metadata = { title: "Moderação" };

const area =
  "w-full rounded-xl border border-border bg-surface p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default async function ModerationAdmin() {
  await requirePermission("moderation.review", "/admin/moderacao");
  const items = await prisma.moderationItem.findMany({
    where: { status: { in: ["PENDING", "ESCALATED"] } },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const ideaIds = items.filter((i) => i.targetType === "idea").map((i) => i.targetId);
  const questionIds = items.filter((i) => i.targetType === "question").map((i) => i.targetId);
  const reportIds = items.filter((i) => i.targetType === "report").map((i) => i.targetId);
  const commentIds = items.filter((i) => i.targetType === "comment").map((i) => i.targetId);
  const [reports, comments, openReports] = await Promise.all([
    prisma.citizenReport.findMany({
      where: { id: { in: reportIds } },
      include: {
        media: { orderBy: { sortOrder: "asc" }, select: { key: true } },
        categoryRef: { select: { name: true } },
      },
    }),
    prisma.comment.findMany({ where: { id: { in: commentIds } } }),
    prisma.citizenReport.findMany({
      where: {
        status: {
          in: [
            "REGISTERED",
            "FORWARDED",
            "ACKNOWLEDGED",
            "IN_PROGRESS",
            "SOLUTION_REPORTED",
            "REOPENED",
            "RESOLVED",
          ],
        },
      },
      orderBy: { createdAt: "asc" },
      take: 50,
      include: { _count: { select: { supports: true } } },
    }),
  ]);
  const reportById = new Map(reports.map((r) => [r.id, r]));
  const commentById = new Map(comments.map((c) => [c.id, c]));
  const [ideas, questions, inProgress, published] = await Promise.all([
    prisma.citizenIdea.findMany({ where: { id: { in: ideaIds } } }),
    prisma.citizenQuestion.findMany({
      where: { id: { in: questionIds } },
      include: { representative: { select: { ballotName: true } } },
    }),
    prisma.citizenQuestion.findMany({
      where: { status: { in: ["FORWARDING_AUTHORIZED", "AWAITING_RESPONSE", "DELIVERED"] } },
      orderBy: { createdAt: "asc" },
      take: 50,
      include: {
        representative: { select: { ballotName: true } },
        _count: { select: { supports: true } },
      },
    }),
    prisma.citizenIdea.findMany({
      where: { moderation: "APPROVED", status: { not: "ARCHIVED" } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { _count: { select: { supports: true } } },
    }),
  ]);
  const ideaById = new Map(ideas.map((i) => [i.id, i]));
  const questionById = new Map(questions.map((q) => [q.id, q]));

  return (
    <div className="space-y-10">
      <section className="space-y-4" aria-labelledby="fila">
        <h1 id="fila" className="page-title">
          Moderação
        </h1>
        <p className="text-sm text-muted-foreground">
          Nada enviado por cidadãos aparece no site antes de uma decisão aqui. Os sinais automáticos
          só chamam atenção: a decisão é sempre humana e fica registrada na auditoria.
        </p>
        {items.length === 0 && <p className="text-muted-foreground">Fila vazia.</p>}
        <ul className="space-y-4">
          {items.map((it) => {
            const idea = it.targetType === "idea" ? ideaById.get(it.targetId) : undefined;
            const q = it.targetType === "question" ? questionById.get(it.targetId) : undefined;
            const rep = it.targetType === "report" ? reportById.get(it.targetId) : undefined;
            const com = it.targetType === "comment" ? commentById.get(it.targetId) : undefined;
            const heading =
              idea?.title ??
              q?.subject ??
              (rep
                ? (rep.title ?? `${REPORT_CATEGORY[rep.category]}: ${rep.locationHint ?? ""}`)
                : undefined) ??
              (com
                ? `${com.targetType === "topic" ? "Opinião" : "Comentário"}: ${com.body.slice(0, 50)}`
                : "(conteúdo removido)");
            const KIND: Record<string, string> = {
              idea: "Ideia",
              question: "Pergunta",
              report: "Problema",
              comment: "Comentário",
            };
            return (
              <li key={it.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge tone="info">{KIND[it.targetType] ?? it.targetType}</Badge>
                  <time dateTime={it.createdAt.toISOString()}>{formatDateTime(it.createdAt)}</time>
                  {it.flags.map((f) => (
                    <Badge key={f} tone="warning">
                      {f}
                    </Badge>
                  ))}
                </div>
                <h2 className="font-semibold">{heading}</h2>
                {idea && (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="font-medium">Categoria:</span> {idea.category}
                    </p>
                    <p className="whitespace-pre-wrap">
                      <span className="font-medium">Problema:</span> {idea.problem}
                    </p>
                    <p className="whitespace-pre-wrap">
                      <span className="font-medium">Proposta:</span> {idea.proposal}
                    </p>
                    {idea.justification && (
                      <p className="whitespace-pre-wrap">
                        <span className="font-medium">Justificativa:</span> {idea.justification}
                      </p>
                    )}
                    {idea.references && (
                      <p className="whitespace-pre-wrap break-words">
                        <span className="font-medium">Referências:</span> {idea.references}
                      </p>
                    )}
                  </div>
                )}
                {q && (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="font-medium">Para:</span>{" "}
                      {q.representative?.ballotName ?? q.agencyName ?? "—"} ·{" "}
                      {q.visibility === "PUBLIC" ? "pública" : "privada"} · protocolo {q.protocol}
                    </p>
                    <p className="whitespace-pre-wrap">{q.body}</p>
                  </div>
                )}
                {rep && (
                  <div className="space-y-2 text-sm">
                    <p className="text-muted-foreground">
                      {rep.protocol} · {rep.categoryRef?.name ?? REPORT_CATEGORY[rep.category]} ·{" "}
                      {rep.locationHint}
                      {rep.anonymous ? " · pediu anonimato público" : ""}
                    </p>
                    <p className="whitespace-pre-wrap">{rep.description}</p>
                    {rep.media.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {rep.media.map((m, i) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={m.key}
                            src={`/api/fotos/${m.key}`}
                            alt={`Foto ${i + 1} enviada (conferir rostos, placas e dados pessoais)`}
                            className="max-h-64 rounded-xl border border-border"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {com && (
                  <div className="space-y-1 text-sm">
                    <p className="whitespace-pre-wrap">{com.body}</p>
                    {com.targetType === "report" && (
                      <Link href={`/meu-bairro/ocorrencias/${com.targetId}`} className="underline">
                        Ver a ocorrência
                      </Link>
                    )}
                    {com.targetType === "idea" && (
                      <Link href={`/ideias/${com.targetId}`} className="underline">
                        Ver a ideia
                      </Link>
                    )}
                    {com.targetType === "bill" && (
                      <Link href={`/projetos-de-lei/${com.targetId}#opiniao`} className="underline">
                        Ver o projeto
                      </Link>
                    )}
                    {com.targetType === "topic" && (
                      <p className="text-muted-foreground">
                        Mural, tema: {opinionTopicLabel(com.targetId) ?? com.targetId}
                      </p>
                    )}
                  </div>
                )}
                <form action={decideModeration} className="space-y-2">
                  <input type="hidden" name="itemId" value={it.id} />
                  <Label htmlFor={`nota-${it.id}`}>
                    Motivo (obrigatório para recusar; vai para o autor)
                  </Label>
                  <textarea
                    id={`nota-${it.id}`}
                    name="note"
                    rows={2}
                    maxLength={500}
                    className={area}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="sm" name="decision" value="approve">
                      Aprovar<span className="sr-only"> {heading}</span>
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      name="decision"
                      value="reject"
                    >
                      Recusar<span className="sr-only"> {heading}</span>
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="andamento">
        <h2 id="andamento" className="section-title">
          Perguntas em andamento
        </h2>
        <p className="text-sm text-muted-foreground">
          Registre a entrega pelo canal oficial do representante e, quando chegar, a resposta como
          foi recebida. Autor e apoiadores são avisados a cada etapa.
        </p>
        {inProgress.length === 0 && (
          <p className="text-muted-foreground">Nenhuma pergunta em andamento.</p>
        )}
        <ul className="space-y-4">
          {inProgress.map((q) => (
            <li key={q.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge>{QUESTION_STATUS[q.status]}</Badge>
                <span>{q.protocol}</span>
                <span>{q._count.supports} apoios</span>
              </div>
              <h3 className="font-semibold">
                <Link
                  href={`/minha-voz/${q.protocol}`}
                  className="underline-offset-2 hover:underline"
                >
                  {q.subject}
                </Link>
              </h3>
              <p className="text-sm">Para {q.representative?.ballotName ?? q.agencyName ?? "—"}</p>
              {q.status === "FORWARDING_AUTHORIZED" ? (
                <form action={registerDelivery} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="questionId" value={q.id} />
                  <div className="grid gap-1">
                    <Label htmlFor={`canal-${q.id}`}>Canal da entrega</Label>
                    <Input
                      id={`canal-${q.id}`}
                      name="channel"
                      required
                      minLength={3}
                      maxLength={120}
                      placeholder="E-mail oficial do gabinete"
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Registrar entrega<span className="sr-only"> de {q.subject}</span>
                  </Button>
                </form>
              ) : (
                <form action={registerResponse} className="space-y-2">
                  <input type="hidden" name="questionId" value={q.id} />
                  <Label htmlFor={`resp-${q.id}`}>Resposta recebida (texto integral)</Label>
                  <textarea
                    id={`resp-${q.id}`}
                    name="body"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={5000}
                    className={area}
                  />
                  <Button type="submit" size="sm">
                    Publicar resposta<span className="sr-only"> de {q.subject}</span>
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="problemas">
        <h2 id="problemas" className="section-title">
          Ocorrências publicadas
        </h2>
        <p className="text-sm text-muted-foreground">
          Cada mudança vira uma etapa da linha do tempo pública. Encaminhamento exige o canal;
          &quot;solução confirmada&quot; exige dizer como foi confirmada (foto, visita ou morador).
          Uma resposta, sozinha, nunca resolve a ocorrência. Para duplicadas, informe o protocolo da
          original.
        </p>
        {openReports.length === 0 && (
          <p className="text-muted-foreground">Nenhuma ocorrência aberta.</p>
        )}
        <ul className="space-y-3">
          {openReports.map((r) => {
            const label = r.title ?? `${REPORT_CATEGORY[r.category]}: ${r.locationHint ?? ""}`;
            return (
              <li key={r.id} className="space-y-2 rounded-3xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge>{REPORT_STATUS[r.status]}</Badge>
                  <span>{r._count.supports} apoios</span>
                  <code>{r.protocol ?? r.id}</code>
                </div>
                <Link
                  href={`/meu-bairro/ocorrencias/${r.protocol ?? r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {label}
                </Link>
                <form action={setReportStatus} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <input type="hidden" name="reportId" value={r.id} />
                  <div className="grid gap-1">
                    <Label htmlFor={`rs-${r.id}`}>Nova situação</Label>
                    <select
                      id={`rs-${r.id}`}
                      name="status"
                      className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
                    >
                      {(
                        [
                          "FORWARDED",
                          "ACKNOWLEDGED",
                          "IN_PROGRESS",
                          "SOLUTION_REPORTED",
                          "RESOLVED",
                          "REOPENED",
                          "DUPLICATE",
                        ] as const
                      ).map((k) => (
                        <option key={k} value={k}>
                          {REPORT_STATUS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`rf-${r.id}`}>Encaminhada para / canal</Label>
                    <Input
                      id={`rf-${r.id}`}
                      name="forwardedTo"
                      maxLength={200}
                      placeholder="Ouvidoria, e-mail oficial"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`rp-${r.id}`}>Protocolo oficial</Label>
                    <Input id={`rp-${r.id}`} name="externalProtocol" maxLength={80} />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`re-${r.id}`}>Previsão de resolução</Label>
                    <Input id={`re-${r.id}`} name="expectedAt" type="date" />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`rd-${r.id}`}>Original (se duplicada)</Label>
                    <Input
                      id={`rd-${r.id}`}
                      name="duplicateOfId"
                      maxLength={64}
                      placeholder="G360-2026-000001"
                    />
                  </div>
                  <div className="grid gap-1 sm:col-span-2 lg:col-span-3">
                    <Label htmlFor={`rn-${r.id}`}>
                      Nota pública (obrigatória para confirmar solução ou reabrir)
                    </Label>
                    <textarea
                      id={`rn-${r.id}`}
                      name="note"
                      rows={2}
                      maxLength={1000}
                      className={area}
                    />
                  </div>
                  <div>
                    <Button type="submit" size="sm" variant="outline">
                      Salvar<span className="sr-only"> situação de {label}</span>
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4" aria-labelledby="ideias">
        <h2 id="ideias" className="section-title">
          Ideias publicadas
        </h2>
        {published.length === 0 && (
          <p className="text-muted-foreground">Nenhuma ideia publicada.</p>
        )}
        <ul className="space-y-3">
          {published.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-end justify-between gap-3 rounded-3xl border border-border bg-surface p-5"
            >
              <div>
                <Link
                  href={`/ideias/${i.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {i.title}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {i._count.supports} apoios · {IDEA_STATUS[i.status]}
                </p>
              </div>
              <form action={setIdeaStatus} className="flex items-end gap-2">
                <input type="hidden" name="ideaId" value={i.id} />
                <div className="grid gap-1">
                  <Label htmlFor={`st-${i.id}`}>Etapa</Label>
                  <select
                    id={`st-${i.id}`}
                    name="status"
                    defaultValue={i.status}
                    className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
                  >
                    {Object.entries(IDEA_STATUS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Salvar<span className="sr-only"> etapa de {i.title}</span>
                </Button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
