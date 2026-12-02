import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Button } from "@g360/ui";
import { CONSULTATION_OPTION, consultationState, formatDate } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { voteConsultation } from "@/app/participacao/actions";
import { getViewer } from "@/lib/authz";
import { getConsultation } from "@/lib/participation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Consulta pública" };

const STATE_LABEL = { SCHEDULED: "Agendada", OPEN: "Aberta", CLOSED: "Encerrada" } as const;

export default async function ConsultationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const c = await getConsultation(id, viewer?.user.id);
  if (!c) notFound();
  const st = consultationState(c);
  const options = Object.entries(CONSULTATION_OPTION) as [
    keyof typeof CONSULTATION_OPTION,
    string,
  ][];
  return (
    <>
      <PageHeader
        eyebrow="Consulta pública"
        title={c.title}
        description={`De ${formatDate(c.opensAt)} a ${formatDate(c.closesAt)}`}
      >
        <Badge className="mt-4" tone={st === "OPEN" ? "success" : "neutral"}>
          {STATE_LABEL[st]}
        </Badge>
      </PageHeader>
      <div className="container-page max-w-3xl space-y-8 py-8">
        <p className="whitespace-pre-line">{c.description}</p>
        {c.project && c.project.status === "PUBLISHED" && (
          <p className="text-sm">
            Projeto relacionado:{" "}
            <Link href={`/projetos-de-lei/${c.project.id}`} className="underline">
              {c.project.kind} {c.project.number}/{c.project.year}
            </Link>
          </p>
        )}
        <section aria-labelledby="opinar" className="space-y-3">
          <h2 id="opinar" className="text-lg font-semibold">
            Sua opinião
          </h2>
          {st !== "OPEN" ? (
            <p className="text-muted-foreground">
              {st === "SCHEDULED" ? "A consulta ainda não abriu." : "A consulta está encerrada."}
            </p>
          ) : !viewer ? (
            <p>
              <Link
                href={`/entrar?retorno=${encodeURIComponent(`/consultas/${c.id}`)}`}
                className="font-medium underline"
              >
                Entre na sua conta
              </Link>{" "}
              para participar. Cada conta conta uma vez.
            </p>
          ) : (
            <form action={voteConsultation} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={c.id} />
              {options.map(([k, label]) => (
                <Button
                  key={k}
                  type="submit"
                  name="option"
                  value={k}
                  variant={c.myVote === k ? "primary" : "outline"}
                  aria-pressed={c.myVote === k}
                >
                  {label}
                </Button>
              ))}
            </form>
          )}
          {c.myVote && st === "OPEN" && (
            <p className="text-sm text-muted-foreground" role="status">
              Sua resposta: {CONSULTATION_OPTION[c.myVote as keyof typeof CONSULTATION_OPTION]}.
              Você pode mudar até o encerramento.
            </p>
          )}
        </section>
        <section aria-labelledby="resultado" className="space-y-3">
          <h2 id="resultado" className="text-lg font-semibold">
            Resultado parcial
          </h2>
          <p className="text-sm text-muted-foreground">
            {c.total} {c.total === 1 ? "participação" : "participações"}. Consulta consultiva, sem
            valor estatístico: reflete apenas quem escolheu participar.
          </p>
          <table className="w-full text-sm">
            <caption className="sr-only">Respostas por opção</caption>
            <thead>
              <tr className="border-b border-border text-left">
                <th scope="col" className="py-2">
                  Opção
                </th>
                <th scope="col" className="py-2 text-right">
                  Respostas
                </th>
                <th scope="col" className="py-2 text-right">
                  %
                </th>
              </tr>
            </thead>
            <tbody>
              {options.map(([k, label]) => {
                const n = c.tally[k] ?? 0;
                return (
                  <tr key={k} className="border-b border-border">
                    <th scope="row" className="py-2 text-left font-normal">
                      {label}
                    </th>
                    <td className="py-2 text-right tabular-nums">{n}</td>
                    <td className="py-2 text-right tabular-nums">
                      {c.total ? `${Math.round((n / c.total) * 100)}%` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
