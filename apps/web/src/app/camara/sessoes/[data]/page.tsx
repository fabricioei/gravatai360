import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { VOTE_CHOICE, VOTE_ORDER, tallyVotes, type VoteChoice } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { PageBody, PageSection } from "@/components/page-layout";
import { PageShare } from "@/components/page-share";
import { VOTE_COLOR } from "@/components/bill/scoreboard";
import { projectTitle } from "@/components/legislative";
import { getSessionDay, listSessionDays, projectPath, type SessionBallot } from "@/lib/legislative";
import { scoreLabel, sessionDayLabel, sessionKindsLabel } from "@/lib/session-labels";
import { shareMetadata } from "@/lib/share-cards";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

type Params = { data: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { data } = await params;
  const s = await getSessionDay(data).catch(() => null);
  if (!s) return { title: "Sessão não encontrada" };
  const title = `O que a Câmara decidiu em ${sessionDayLabel(s.day)}`;
  const description = `${sessionKindsLabel(s.sessions.map((x) => x.kind))} da Câmara de Gravataí: ${s.ballots.length} votações${s.divided.length ? `, ${s.divided.length} com votos contrários` : ""}, ${s.present.length} vereadores presentes. Voto a voto, com o registro oficial.`;
  const path = `/camara/sessoes/${s.day}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    ...shareMetadata({
      title: `${title} · ${SITE.name}`,
      description,
      path,
      image: `${path}/imagem`,
      type: "article",
    }),
  };
}

function Tally({ choices }: { choices: VoteChoice[] }) {
  const t = tallyVotes(choices);
  const shown = VOTE_ORDER.filter((k) => t.counts[k] > 0);
  return (
    <div
      className="mt-3 flex h-2 gap-[3px] overflow-hidden rounded-full"
      role="img"
      aria-label={shown.map((k) => `${t.counts[k]} ${VOTE_CHOICE[k].toLowerCase()}`).join(", ")}
    >
      {shown.map((k) => (
        <span
          key={k}
          className={`h-full ${VOTE_COLOR[k]}`}
          style={{ width: `${(t.counts[k] / t.total) * 100}%` }}
        />
      ))}
    </div>
  );
}

const CHOICE_TITLE: Record<VoteChoice, string> = {
  YES: "A favor",
  NO: "Contra",
  ABSTENTION: "Abstenção",
  ABSENT: "Ausentes",
  IMPEDED: "Impedidos",
  UNAVAILABLE: "Sem informação (inclui quem presidia a sessão)",
};

async function BallotHead({ b }: { b: SessionBallot }) {
  const href = await projectPath(b.project);
  return (
    <>
      <p className="text-xs font-medium text-muted-foreground">
        {[b.result, b.roundLabel].filter(Boolean).join(" · ") || "Votação"}
      </p>
      <h3 className="mt-1 text-lg font-semibold leading-snug tracking-[-0.02em]">
        <Link href={`${href}#votacoes`} className="hover:underline hover:underline-offset-4">
          {projectTitle(b.project)}
        </Link>{" "}
        <span className="whitespace-nowrap font-medium tabular-nums text-muted-foreground">
          · {scoreLabel(b.votes.map((v) => v.choice))}
        </span>
      </h3>
      <p className="mt-1 line-clamp-3 text-pretty text-sm leading-relaxed text-muted-foreground">
        {b.project.summary}
      </p>
    </>
  );
}

export default async function SessionDayPage({ params }: { params: Promise<Params> }) {
  const { data } = await params;
  const s = await getSessionDay(data);
  if (!s) notFound();
  const days = await listSessionDays().catch(() => []);
  const i = days.findIndex((d) => d.day === s.day);
  const newer = i > 0 ? days[i - 1] : null;
  const older = i >= 0 && i < days.length - 1 ? days[i + 1] : null;
  const path = `/camara/sessoes/${s.day}`;
  const unanimous = s.ballots.filter((b) => !b.divided);
  const total = s.present.length + s.absent.length;
  const firstDivided = s.divided[0];

  return (
    <>
      <PageHeader
        eyebrow="Política · Câmara"
        title={`O que a Câmara decidiu em ${sessionDayLabel(s.day, false)}`}
        description={`${sessionKindsLabel(s.sessions.map((x) => x.kind))} de ${sessionDayLabel(s.day)}. Cada votação nominal e a presença dos vereadores, como a Câmara publicou.`}
        back={{ href: "/camara/sessoes", label: "Todas as sessões" }}
      >
        <PageShare
          path={path}
          title={`O que a Câmara decidiu em ${sessionDayLabel(s.day)}`}
          text={
            firstDivided
              ? `Câmara de Gravataí, ${sessionDayLabel(s.day)}: ${projectTitle(firstDivided.project)} teve ${scoreLabel(firstDivided.votes.map((v) => v.choice))}. Veja como cada vereador votou:`
              : `Câmara de Gravataí, ${sessionDayLabel(s.day)}: veja o que foi votado e quem estava presente:`
          }
          imageBase={`${path}/imagem`}
        />
      </PageHeader>
      <PageBody>
        <dl className="fact-row">
          <div>
            <dt className="text-sm text-muted-foreground">Votações nominais</dt>
            <dd className="stat-value">{s.ballots.length}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Com votos contrários</dt>
            <dd className="stat-value">{s.divided.length}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Vereadores presentes</dt>
            <dd className="stat-value">
              {total ? `${s.present.length} de ${total}` : "Sem lista"}
            </dd>
          </div>
        </dl>

        {s.divided.length > 0 && (
          <PageSection
            id="divididas"
            anchor="divididas"
            title="Votações com votos contrários"
            description="Quando nem todos votaram igual. O nome de cada vereador leva ao perfil, com o histórico de votos."
          >
            <ul className="row-plain">
              {s.divided.map((b) => (
                <li key={b.key} className="py-6">
                  <BallotHead b={b} />
                  <Tally choices={b.votes.map((v) => v.choice)} />
                  <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {VOTE_ORDER.filter((k) => b.votes.some((v) => v.choice === k)).map((k) => (
                      <div key={k}>
                        <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                          <span
                            className={`size-2 rounded-full ${VOTE_COLOR[k]}`}
                            aria-hidden="true"
                          />
                          {CHOICE_TITLE[k]} ({b.votes.filter((v) => v.choice === k).length})
                        </dt>
                        <dd className="mt-1 text-sm leading-relaxed">
                          {b.votes
                            .filter((v) => v.choice === k)
                            .map((v, n, arr) => (
                              <span key={v.rep.slug}>
                                <Link
                                  href={`/representantes/${v.rep.slug}`}
                                  className="underline-offset-4 hover:underline"
                                >
                                  {v.rep.ballotName}
                                </Link>
                                {n < arr.length - 1 ? ", " : ""}
                              </span>
                            ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </PageSection>
        )}

        <PageSection
          id="votacoes"
          anchor="votacoes"
          title={s.divided.length ? "Demais votações" : "Votações"}
          description={
            unanimous.length
              ? "Sem votos contrários. Abra a matéria para ver o voto de cada vereador e o documento oficial."
              : undefined
          }
        >
          {unanimous.length === 0 ? (
            <p className="text-muted-foreground">
              {s.ballots.length === 0
                ? "Nenhuma votação nominal publicada para este dia."
                : "Todas as votações do dia tiveram votos contrários (acima)."}
            </p>
          ) : (
            <ul className="row-plain">
              {unanimous.map((b) => (
                <li key={b.key} className="py-5">
                  <BallotHead b={b} />
                </li>
              ))}
            </ul>
          )}
        </PageSection>

        <PageSection
          id="presenca"
          anchor="presenca"
          title="Presença"
          description="Lista de presença publicada pela Câmara. Ausência justificada aparece com a justificativa."
        >
          {total === 0 ? (
            <p className="text-muted-foreground">
              A lista de presença deste dia ainda não foi importada.
            </p>
          ) : (
            <div className="space-y-6">
              {s.absent.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">Ausentes ({s.absent.length})</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.absent.map((p) => (
                      <li key={p.slug}>
                        <Link
                          href={`/representantes/${p.slug}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {p.ballotName}
                        </Link>
                        <span className="text-muted-foreground">
                          {p.justification
                            ? ` · justificada: ${p.justification}`
                            : " · sem justificativa registrada"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <h3 className="text-sm font-semibold">Presentes ({s.present.length})</h3>
                <p className="mt-2 text-sm leading-relaxed">
                  {s.present.map((p, n) => (
                    <span key={p.slug}>
                      <Link
                        href={`/representantes/${p.slug}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {p.ballotName}
                      </Link>
                      {n < s.present.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          )}
        </PageSection>

        <PageSection id="fonte" title="Fonte oficial">
          <ul className="space-y-2 text-sm">
            {s.sessions.map((x) => (
              <li key={x.id} className="flex flex-wrap gap-x-4 gap-y-1">
                <span className="font-medium">
                  Sessão {x.kind.toLowerCase()}
                  {x.number ? ` nº ${x.number}` : ""}
                </span>
                {[
                  ["Página da sessão", x.sourceUrl],
                  ["Ata", x.minutesUrl],
                  ["Pauta", x.agendaUrl],
                ]
                  .filter((l): l is [string, string] => !!l[1])
                  .map(([label, href]) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-accent-strong underline-offset-4 hover:underline"
                    >
                      {label} <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  ))}
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Votos e presença como publicados pela Câmara Municipal de Gravataí. Viu algo errado?{" "}
            <Link href="/correcoes" className="underline underline-offset-4">
              Peça uma correção
            </Link>
            .
          </p>
        </PageSection>

        <nav
          aria-label="Outras sessões"
          className="flex flex-wrap justify-between gap-3 border-t border-border pt-6"
        >
          {older ? (
            <Link
              href={`/camara/sessoes/${older.day}`}
              className="inline-flex min-h-11 items-center gap-2 font-medium"
            >
              <ArrowLeft className="size-4" aria-hidden="true" /> {sessionDayLabel(older.day)}
            </Link>
          ) : (
            <span />
          )}
          {newer && (
            <Link
              href={`/camara/sessoes/${newer.day}`}
              className="inline-flex min-h-11 items-center gap-2 font-medium"
            >
              {sessionDayLabel(newer.day)} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </nav>
      </PageBody>
    </>
  );
}
