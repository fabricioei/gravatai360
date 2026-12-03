import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@g360/ui";
import { QUESTION_STATUS, formatDate, hasPermission } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SupportButton } from "@/components/participation";
import { toggleQuestionSupport } from "@/app/participacao/actions";
import { getViewer } from "@/lib/authz";
import { getQuestion, publicName } from "@/lib/participation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pergunta", robots: { index: false } };

/** Linha do tempo do questionamento, na ordem do fluxo. */
const FLOW = [
  "MODERATION",
  "FORWARDING_AUTHORIZED",
  "DELIVERED",
  "AWAITING_RESPONSE",
  "ANSWERED",
  "PUBLISHED",
] as const;

export default async function QuestionPage({
  params,
  searchParams,
}: {
  params: Promise<{ protocolo: string }>;
  searchParams: Promise<{ enviada?: string }>;
}) {
  const { protocolo } = await params;
  if (!/^G360-\d{4}-[A-Z0-9]{6}$/.test(protocolo)) notFound();
  const sent = (await searchParams).enviada === "1";
  const viewer = await getViewer();
  const q = await getQuestion(
    protocolo,
    viewer
      ? { userId: viewer.user.id, canModerate: hasPermission(viewer.roles, "moderation.review") }
      : undefined,
  );
  if (!q) notFound();
  const reached = FLOW.indexOf(q.status as (typeof FLOW)[number]);
  return (
    <>
      <PageHeader
        eyebrow={`Minha Voz · protocolo ${q.protocol}`}
        title={q.subject}
        description={`Para ${q.representative?.ballotName ?? q.agencyName ?? "—"} · por ${publicName(q.user.name)} em ${formatDate(q.createdAt)}`}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Badge tone={q.status === "REJECTED" ? "danger" : "neutral"}>
            {QUESTION_STATUS[q.status]}
          </Badge>
          {q.visibility === "PRIVATE" && <Badge tone="info">Privada</Badge>}
          {q.isPublic && (
            <SupportButton
              action={toggleQuestionSupport}
              id={q.id}
              supported={q.supported}
              count={q._count.supports}
              returnTo={`/minha-voz/${q.protocol}`}
              label={q.subject}
              disabled={q.isOwner}
            />
          )}
        </div>
      </PageHeader>
      <div className="container-page max-w-3xl space-y-8 py-8">
        {sent && (
          <p
            role="status"
            className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-success"
          >
            Pergunta recebida com o protocolo {q.protocol}. Ela passa por moderação antes de ser
            encaminhada. Você recebe um aviso a cada etapa.
          </p>
        )}
        <section className="space-y-1">
          <h2 className="text-lg font-semibold">Pergunta</h2>
          <p className="whitespace-pre-line">{q.body}</p>
        </section>
        {q.status !== "REJECTED" && (
          <section aria-labelledby="andamento" className="space-y-2">
            <h2 id="andamento" className="text-lg font-semibold">
              Andamento
            </h2>
            <ol className="space-y-1 text-sm">
              {FLOW.map((s, i) => (
                <li key={s} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`inline-block size-2.5 rounded-full ${i <= reached ? "bg-success" : "bg-border"}`}
                  />
                  <span className={i <= reached ? "" : "text-muted-foreground"}>
                    {QUESTION_STATUS[s]}
                    {i <= reached ? "" : " (pendente)"}
                  </span>
                </li>
              ))}
            </ol>
            {q.deliveredAt && (
              <p className="text-sm text-muted-foreground">
                Entrega registrada em {formatDate(q.deliveredAt)}
                {q.deliveryChannel ? ` por ${q.deliveryChannel}` : ""}.
              </p>
            )}
          </section>
        )}
        <section aria-labelledby="respostas" className="space-y-3">
          <h2 id="respostas" className="text-lg font-semibold">
            Respostas
          </h2>
          {q.responses.length === 0 ? (
            <p className="text-muted-foreground">Ainda não há resposta publicada.</p>
          ) : (
            q.responses.map((r) => (
              <article key={r.id} className="rounded-2xl border border-border p-5">
                <p className="text-xs text-muted-foreground">
                  {q.representative?.ballotName ?? "Representante"} · {formatDate(r.createdAt)}
                </p>
                <p className="mt-2 whitespace-pre-line">{r.body}</p>
              </article>
            ))
          )}
        </section>
        <p className="text-sm text-muted-foreground">
          <Link href="/minha-voz" className="underline">
            Voltar para Minha Voz
          </Link>
        </p>
      </div>
    </>
  );
}
