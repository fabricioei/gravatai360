import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import { OFFICE_LABEL, QUESTION_STATUS, formatDate } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/procurement";
import { QuestionForm } from "@/components/participation-forms";
import { getViewer } from "@/lib/authz";
import { listActiveByOffice } from "@/lib/legislative";
import { listPublicQuestions, publicName } from "@/lib/participation";

export const metadata: Metadata = {
  title: "Minha Voz",
  description:
    "Pergunte a vereadores e ao prefeito, apoie perguntas de outras pessoas e acompanhe as respostas.",
};
export const dynamic = "force-dynamic";

export default async function MinhaVozPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string; para?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const [viewer, reps, data] = await Promise.all([
    getViewer(),
    listActiveByOffice(["MAYOR", "VICE_MAYOR", "COUNCILOR"]).catch(() => []),
    listPublicQuestions(page).catch(() => ({ rows: [], total: 0, pages: 1 })),
  ]);
  const options = reps.map((r) => ({
    id: r.id,
    label: `${r.ballotName} · ${OFFICE_LABEL[r.term.office]}`,
  }));
  return (
    <>
      <PageHeader
        eyebrow="Participação"
        title="Minha Voz"
        description="Faça uma pergunta a um representante. A equipe modera, registra a entrega e publica a resposta quando houver. O protocolo é interno do Gravataí360, não é protocolo oficial do órgão."
      />
      <div className="container-page grid gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="perguntar" className="space-y-4">
          <h2 id="perguntar" className="text-xl font-semibold">
            Fazer uma pergunta
          </h2>
          {!viewer ? (
            <p>
              <Link href="/entrar?retorno=%2Fminha-voz" className="font-medium underline">
                Entre na sua conta
              </Link>{" "}
              para perguntar. Isso evita abuso e permite avisar você quando houver resposta.
            </p>
          ) : options.length === 0 ? (
            <p className="text-muted-foreground">
              Ainda não há representantes publicados no site. As perguntas abrem assim que os perfis
              forem revisados.
            </p>
          ) : (
            <QuestionForm representatives={options} defaultRepresentative={sp.para} />
          )}
        </section>
        <section aria-labelledby="publicas" className="space-y-4">
          <h2 id="publicas" className="text-xl font-semibold">
            Perguntas públicas
          </h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {data.total} {data.total === 1 ? "pergunta" : "perguntas"}
          </p>
          {data.total === 0 && (
            <p className="text-muted-foreground">Nenhuma pergunta pública aprovada até agora.</p>
          )}
          <ul className="space-y-3">
            {data.rows.map((q) => (
              <li key={q.id}>
                <Link href={`/minha-voz/${q.protocol}`} className="group block">
                  <Card className="space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{q.subject}</span>
                      <Badge
                        tone={
                          q.status === "ANSWERED" || q.status === "PUBLISHED"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {QUESTION_STATUS[q.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Para {q.representative?.ballotName ?? q.agencyName ?? "—"} · por{" "}
                      {publicName(q.user.name)} em {formatDate(q.createdAt)} · {q._count.supports}{" "}
                      {q._count.supports === 1 ? "apoio" : "apoios"}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <Pager
            page={page}
            pages={data.pages}
            href={(p) => (p > 1 ? `/minha-voz?pagina=${p}` : "/minha-voz")}
            noun="perguntas"
          />
        </section>
      </div>
    </>
  );
}
