import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@g360/ui";
import {
  BILL_FAMILY,
  VOTE_CHOICE,
  billFamily,
  formatDate,
  formatDay,
  type VoteChoice,
} from "@g360/shared";
import { BillImpact } from "@/components/bill-impact";
import { PageHeader } from "@/components/page-header";
import { PlainSummary } from "@/components/plain-summary";
import {
  FollowButton,
  SourceLink,
  StageBadge,
  VoteBadge,
  projectTitle,
} from "@/components/legislative";
import { getViewer } from "@/lib/authz";
import { getProject, isFollowing } from "@/lib/legislative";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getProject(id).catch(() => null);
  if (!p) return { title: "Projeto não encontrado" };
  return { title: projectTitle(p), description: p.summary.slice(0, 200) };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProject(id);
  if (!p) notFound();
  const viewer = await getViewer();
  const following = await isFollowing(viewer?.user.id, "BILL", p.id);
  const family = billFamily(p.kind);

  // Agrupa votos por votação (data + turno)
  const rounds = new Map<string, typeof p.votes>();
  for (const v of p.votes) {
    const key = `${v.votedAt.toISOString()}|${v.roundLabel}`;
    rounds.set(key, [...(rounds.get(key) ?? []), v]);
  }

  return (
    <>
      <PageHeader
        eyebrow={family ? BILL_FAMILY[family].label : "Matéria da Câmara"}
        title={projectTitle(p)}
        description={p.summary}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <StageBadge stage={p.stage} />
          {p.affectsTaxes && <Badge tone="warning">Mexe com impostos ou taxas</Badge>}
          {p.topics.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
          <FollowButton
            targetType="BILL"
            targetId={p.id}
            following={following}
            returnTo={`/projetos-de-lei/${p.id}`}
            label={projectTitle(p)}
          />
        </div>
      </PageHeader>

      <PlainSummary kind="bill" id={p.id} className="container-page max-w-3xl pt-8" />
      <BillImpact project={p} className="container-page max-w-3xl pt-8" />
      <div className="container-page grid gap-6 py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="votacoes" className="space-y-4">
          <h2 id="votacoes" className="section-title">
            Votações
          </h2>
          {rounds.size === 0 && (
            <p className="text-muted-foreground">Ainda não há votação nominal publicada.</p>
          )}
          {[...rounds.values()].map((votes) => {
            const first = votes[0]!;
            const tally = votes.reduce<Partial<Record<VoteChoice, number>>>(
              (acc, v) => ({ ...acc, [v.choice]: (acc[v.choice] ?? 0) + 1 }),
              {},
            );
            return (
              <Card key={`${first.votedAt.toISOString()}${first.roundLabel}`}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {formatDate(first.votedAt)}
                    {first.roundLabel ? ` · ${first.roundLabel}` : ""}
                    {first.session
                      ? ` · Sessão ${first.session.kind.toLowerCase()}${first.session.number ? ` nº ${first.session.number}` : ""}`
                      : ""}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {(Object.keys(VOTE_CHOICE) as VoteChoice[])
                      .filter((k) => tally[k])
                      .map((k) => `${VOTE_CHOICE[k]}: ${tally[k]}`)
                      .join(" · ")}
                    {first.result ? ` · Resultado: ${first.result}` : ""}
                  </p>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-border">
                    {votes.map((v) => (
                      <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                        <Link
                          href={`/representantes/${v.representative.slug}`}
                          className="font-medium hover:underline"
                        >
                          {v.representative.ballotName}
                        </Link>
                        <VoteBadge choice={v.choice} />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3">
                    <SourceLink href={first.sourceUrl} label="Registro oficial da votação" />
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ficha</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-muted-foreground">Autoria</p>
                <ul>
                  {p.authors.length === 0 && <li>Não informada</li>}
                  {p.authors.map((a) => (
                    <li key={a.authorName}>
                      {a.representative?.status === "PUBLISHED" ? (
                        <Link
                          href={`/representantes/${a.representative.slug}`}
                          className="text-accent-strong underline"
                        >
                          {a.authorName}
                        </Link>
                      ) : (
                        a.authorName
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              {p.filedAt && (
                <div>
                  <p className="text-muted-foreground">Apresentado em</p>
                  <p>{formatDay(p.filedAt)}</p>
                </div>
              )}
              {p.law?.status === "PUBLISHED" && (
                <div>
                  <p className="text-muted-foreground">Virou lei</p>
                  <SourceLink
                    href={p.law.officialUrl}
                    label={`${p.law.kind} ${p.law.number}/${p.law.year}`}
                  />
                </div>
              )}
              <div className="flex flex-col gap-1">
                <SourceLink href={p.sourceUrl} label="Página oficial do projeto" />
                {p.fullTextUrl && <SourceLink href={p.fullTextUrl} label="Texto integral" />}
              </div>
              <p className="text-xs text-muted-foreground">
                Atualizado em {formatDate(p.updatedAt)} · versão {p.version}
              </p>
            </CardContent>
          </Card>
          {p.documents.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Documentos</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {p.documents.map((d) => (
                    <li key={d.id} className="flex gap-2">
                      <FileText
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent-strong underline"
                        >
                          {d.title}
                        </a>
                        <span className="block text-xs text-muted-foreground">
                          {d.kind}
                          {d.date ? ` · ${formatDay(d.date)}` : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
