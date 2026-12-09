import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText, Flag } from "lucide-react";
import { Badge, buttonVariants } from "@g360/ui";
import {
  BILL_FAMILY,
  BILL_STAGE,
  billFamily,
  buildTimeline,
  formatDate,
  formatDay,
  formatDateTime,
  tallyVotes,
} from "@g360/shared";
import { BillDailyImpact, BillImpact } from "@/components/bill-impact";
import { VoteScoreboard, type VoteRound } from "@/components/bill/scoreboard";
import { BillTimeline } from "@/components/bill/timeline";
import { ShareButton } from "@/components/bill/share-button";
import { ExpandableText } from "@/components/bill/expandable-text";
import { VotesExplorer, type ExplorerRound } from "@/components/bill/votes-explorer";
import {
  FollowButton,
  RepresentativeAvatar,
  SourceLink,
  StageBadge,
  projectTitle,
} from "@/components/legislative";
import { getViewer } from "@/lib/authz";
import {
  getBillOpinions,
  getProject,
  projectPath,
  getRelatedProjects,
  isFollowing,
  partyAt,
} from "@/lib/legislative";
import { listComments } from "@/lib/comments";
import { BillOpinion } from "@/components/bill/opinion";
import { CommentThread } from "@/components/comment-thread";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getProject(id).catch(() => null);
  if (!p) return { title: "Projeto não encontrado" };
  const title = projectTitle(p);
  const description = p.summary.slice(0, 200);
  const path = await projectPath(p);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} · ${SITE.name}`,
      description,
      type: "article",
      url: path,
      siteName: SITE.name,
      locale: "pt_BR",
      images: [{ url: `${path}/imagem?formato=og`, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProject(id);
  if (!p) notFound();
  const viewer = await getViewer();
  const [following, related, opinions, comments] = await Promise.all([
    isFollowing(viewer?.user.id, "BILL", p.id),
    getRelatedProjects(p).catch(() => []),
    getBillOpinions(p.id, viewer?.user.id),
    listComments("bill", p.id, viewer?.user.id),
  ]);
  const family = billFamily(p.kind);
  const title = projectTitle(p);
  const path = await projectPath(p);
  const url = `${SITE.url.replace(/\/+$/, "")}${path}`;

  // Agrupa votos por votação (data + turno)
  const groups = new Map<string, typeof p.votes>();
  for (const v of p.votes) {
    const key = `${v.votedAt.toISOString()}|${v.roundLabel}`;
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  const rounds: VoteRound[] = [...groups.entries()].map(([key, votes]) => {
    const first = votes[0]!;
    return {
      key,
      votedAt: first.votedAt,
      roundLabel: first.roundLabel,
      sessionLabel: first.session
        ? `Sessão ${first.session.kind.toLowerCase()}${first.session.number ? ` nº ${first.session.number}` : ""}`
        : null,
      result: first.result,
      sourceUrl: first.sourceUrl,
      choices: votes.map((v) => v.choice),
    };
  });
  const explorerRounds: ExplorerRound[] = [...groups.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([key, votes]) => {
      const first = votes[0]!;
      return {
        key,
        label: `${formatDate(first.votedAt)}${first.roundLabel ? ` · ${first.roundLabel}` : ""}`,
        votes: votes
          .map((v) => ({
            slug: v.representative.slug,
            name: v.representative.ballotName,
            photoUrl: v.representative.photoUrl,
            party: partyAt(v.representative.terms, v.votedAt),
            choice: v.choice,
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
      };
    });
  const steps = buildTimeline({
    filedAt: p.filedAt,
    sourceUrl: p.sourceUrl,
    documents: p.documents,
    votes: p.votes,
    law: p.law?.status === "PUBLISHED" ? p.law : null,
  });
  const sessions = [
    ...new Map(
      p.votes.filter((v) => v.session).map((v) => [v.session!.sourceUrl, v.session!]),
    ).values(),
  ];
  const citing = related.filter((r) => !r.citedHere);
  const latest = [...rounds].sort((a, b) => b.votedAt.getTime() - a.votedAt.getTime())[0];
  const latestTally = latest ? tallyVotes(latest.choices) : null;

  const facts: { label: string; value: React.ReactNode }[] = [
    {
      label: "Apresentado em",
      value: p.filedAt ? formatDay(p.filedAt) : "Não informado",
    },
    { label: "Última atualização", value: formatDate(p.updatedAt) },
  ];

  return (
    <div className="container-page py-8 sm:py-14">
      {/* Cabeçalho: o que é, autoria e ações. Sem caixas: tipografia e espaço fazem a hierarquia. */}
      <header className="max-w-4xl">
        <p className="text-sm text-muted-foreground">
          <Link href="/projetos-de-lei" className="hover:text-foreground hover:underline">
            Câmara
          </Link>{" "}
          <span aria-hidden="true">›</span>{" "}
          {family ? BILL_FAMILY[family].label : "Matéria da Câmara"}
        </p>
        <h1
          data-reveal
          className="mt-4 text-balance text-[2.75rem] font-semibold leading-[0.98] tracking-[-0.05em] sm:text-6xl lg:text-[4.5rem]"
        >
          {title}
        </h1>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <StageBadge stage={p.stage} />
          {p.affectsTaxes && <Badge tone="warning">Mexe com impostos ou taxas</Badge>}
          {p.topics.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </div>
        <ExpandableText
          text={p.summary}
          className="mt-5 max-w-[62ch] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-lg"
        />

        {latest && latestTally && (
          <a
            href="#placar-oficial"
            className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3.5 text-sm lg:hidden"
          >
            <span>
              <span className="font-semibold text-success">{latestTally.counts.YES}</span>{" "}
              favoráveis ·{" "}
              <span className="font-semibold text-danger">{latestTally.counts.NO}</span> contrários
            </span>
            {latest.result && <span className="font-semibold">{latest.result}</span>}
          </a>
        )}

        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-muted-foreground">Autoria</dt>
            <dd className="mt-1.5 space-y-2">
              {p.authors.length === 0 && <span className="font-medium">Não informada</span>}
              {p.authors.map((a) => {
                const rep = a.representative?.status === "PUBLISHED" ? a.representative : null;
                const party = rep ? partyAt(rep.terms, p.filedAt ?? undefined) : null;
                return (
                  <div key={a.authorName} className="flex items-center gap-2.5">
                    {rep && (
                      <RepresentativeAvatar
                        name={rep.ballotName}
                        photoUrl={rep.photoUrl}
                        size="sm"
                      />
                    )}
                    <span className="min-w-0">
                      {rep ? (
                        <Link
                          href={`/representantes/${rep.slug}`}
                          className="font-medium underline-offset-2 hover:underline"
                        >
                          {a.authorName}
                        </Link>
                      ) : (
                        <span className="font-medium">{a.authorName}</span>
                      )}
                      {party && (
                        <span className="block text-xs text-muted-foreground">{party}</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </dd>
          </div>
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="mt-1.5 font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-2">
          <FollowButton
            targetType="BILL"
            targetId={p.id}
            following={following}
            returnTo={`/projetos-de-lei/${p.id}`}
            label={title}
          />
          <ShareButton
            url={url}
            title={title}
            text={`${title}: ${p.summary.slice(0, 140)}`}
            imageBase={`${path}/imagem`}
          />
          <a
            href={p.fullTextUrl ?? p.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            <ExternalLink aria-hidden="true" /> Ver documento oficial
          </a>
        </div>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-12 sm:mt-14 lg:grid-cols-12">
        <div className="min-w-0 space-y-12 sm:space-y-16 lg:col-span-8">
          <BillDailyImpact project={p} />
          <VoteScoreboard rounds={rounds} />
          <BillImpact project={p} related={related} />
          {explorerRounds.length > 0 && (
            <section aria-labelledby="votacoes" className="space-y-6">
              <h2 id="votacoes" className="section-title">
                Como cada vereador votou
              </h2>
              <VotesExplorer rounds={explorerRounds} />
            </section>
          )}
          <BillOpinion projectId={p.id} opinions={opinions} signedIn={Boolean(viewer)} />
          <div className="border-t border-border pt-10">
            <CommentThread
              targetType="bill"
              targetId={p.id}
              comments={comments}
              canComment
              signedIn={Boolean(viewer)}
              returnTo={`/projetos-de-lei/${p.id}#opiniao`}
            />
          </div>
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="space-y-10 lg:sticky lg:top-24">
            <BillTimeline steps={steps} />
            <section aria-labelledby="fontes" className="space-y-4 border-t border-border pt-8">
              <h2 id="fontes" className="text-lg font-semibold tracking-[-0.02em]">
                Documentos e fontes oficiais
              </h2>
              <ul className="space-y-3 text-sm">
                <li>
                  <SourceLink href={p.sourceUrl} label="Página oficial na Câmara" />
                </li>
                {p.fullTextUrl && (
                  <li>
                    <SourceLink href={p.fullTextUrl} label="Texto integral" />
                  </li>
                )}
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
                        className="text-accent-strong underline underline-offset-2"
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
                {sessions.map((s) => (
                  <li key={s.sourceUrl} className="space-y-1">
                    <SourceLink
                      href={s.sourceUrl}
                      label={`Sessão ${s.kind.toLowerCase()} de ${formatDay(s.date)}`}
                    />
                    {s.minutesUrl && (
                      <span className="block">
                        <SourceLink href={s.minutesUrl} label="Ata da sessão" />
                      </span>
                    )}
                  </li>
                ))}
                {p.law?.status === "PUBLISHED" && (
                  <li>
                    <SourceLink
                      href={p.law.officialUrl}
                      label={`${p.law.kind} ${p.law.number}/${p.law.year}`}
                    />
                  </li>
                )}
              </ul>
              <div className="space-y-2 pt-2 text-xs text-muted-foreground">
                <p>
                  Coletado em {formatDateTime(p.collectedAt)} · atualizado em{" "}
                  {formatDateTime(p.updatedAt)} · versão {p.version}
                </p>
                <Link
                  href="/correcoes"
                  className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-3" })}
                >
                  <Flag aria-hidden="true" /> Solicitar correção
                </Link>
              </div>
            </section>
          </div>
        </aside>
      </div>

      {citing.length > 0 && (
        <section
          aria-labelledby="relacionados"
          className="mt-16 space-y-4 border-t border-border pt-10"
        >
          <h2 id="relacionados" className="section-title">
            Matérias relacionadas
          </h2>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {citing.map((r) => (
              <li key={r.id} className="border-b border-border py-4">
                <Link
                  href={`/projetos-de-lei/${r.id}`}
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {r.kind} {r.number}/{r.year}
                </Link>
                <p className="mt-1 text-xs text-muted-foreground">{BILL_STAGE[r.stage]}</p>
                <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{r.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
