import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@g360/ui";
import {
  CONTACT_CHANNEL,
  OFFICE_LABEL,
  VOTE_CHOICE,
  formatDate,
  formatDay,
  formatPercent,
  type VoteChoice,
} from "@g360/shared";
import {
  FollowButton,
  RepresentativeAvatar,
  SourceLink,
  StageBadge,
  TermLine,
  VoteBadge,
  bioSourceLabel,
  projectTitle,
} from "@/components/legislative";
import { AttendanceSection } from "@/components/attendance";
import { ElectionFacts } from "@/components/election";
import { getViewer } from "@/lib/authz";
import {
  getRepresentativeProfile,
  isFollowing,
  listAuthoredProjects,
  listRepresentativeAttendance,
  listRepresentativeVotes,
} from "@/lib/legislative";

export const dynamic = "force-dynamic";

type Params = { slug: string };
type Search = { voto?: string; assunto?: string; pagina?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getRepresentativeProfile(slug).catch(() => null);
  if (!p) return { title: "Representante não encontrado" };
  const office = p.rep.terms.find((t) => t.isActive)?.office;
  return {
    title: p.rep.ballotName,
    description: `${office ? OFFICE_LABEL[office] : "Representante"} em Gravataí: mandato, partido, votos e canais oficiais, com fonte para cada informação.`,
  };
}

function contactHref(channel: string, value: string): string | null {
  if (channel === "EMAIL") return `mailto:${value}`;
  if (channel === "PHONE") return `tel:${value.replace(/[^\d+]/g, "")}`;
  return /^https:\/\//.test(value) ? value : null;
}

export default async function RepresentativePage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const profile = await getRepresentativeProfile(slug);
  if (!profile) notFound();
  const { rep, stats } = profile;
  const active = rep.terms.find((t) => t.isActive) ?? rep.terms[0];
  const choice = sp.voto && sp.voto in VOTE_CHOICE ? sp.voto : undefined;
  const page = Math.max(1, Math.min(500, Number(sp.pagina) || 1));
  const [viewer, votes, authored, attendance] = await Promise.all([
    getViewer(),
    listRepresentativeVotes(rep.id, { choice, topic: sp.assunto?.slice(0, 60), page }),
    listAuthoredProjects(rep.id),
    listRepresentativeAttendance(rep.id),
  ]);
  const following = await isFollowing(viewer?.user.id, "REPRESENTATIVE", rep.id);
  const path = `/representantes/${rep.slug}`;
  const qs = (over: Partial<Search>) => {
    const u = new URLSearchParams();
    const merged = { voto: choice, assunto: sp.assunto, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, String(v));
    const s = u.toString();
    return s ? `${path}?${s}#votos` : `${path}#votos`;
  };

  return (
    <>
      <div className="container-page pt-6 sm:pt-10">
        <div className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:p-8">
          <RepresentativeAvatar name={rep.ballotName} photoUrl={rep.photoUrl} size="lg" />
          <div className="min-w-0 flex-1 space-y-1">
            {active && (
              <div className="flex flex-wrap gap-2">
                <Badge tone="accent">{OFFICE_LABEL[active.office]}</Badge>
                {!active.isActive && <Badge>Fora do exercício</Badge>}
              </div>
            )}
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{rep.ballotName}</h1>
            <p className="text-muted-foreground">
              {rep.fullName}
              {active && (
                <>
                  {" · "}
                  <TermLine term={active} />
                </>
              )}
            </p>
            {rep.photoSourceUrl && <SourceLink href={rep.photoSourceUrl} label="Origem da foto" />}
          </div>
          <FollowButton
            targetType="REPRESENTATIVE"
            targetId={rep.id}
            following={following}
            returnTo={path}
            label={rep.ballotName}
          />
        </div>
      </div>

      <div className="container-page space-y-8 py-8">
        <section aria-labelledby="numeros">
          <h2 id="numeros" className="sr-only">
            Números do mandato
          </h2>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Votos registrados", stats.totalVotes.toLocaleString("pt-BR")],
              ["Projetos como autor", stats.authored.toLocaleString("pt-BR")],
              [
                "Presença em sessões",
                stats.sessions ? formatPercent(stats.present / stats.sessions) : "Sem registro",
              ],
              ["Último voto", stats.lastVoteAt ? formatDate(stats.lastVoteAt) : "Sem registro"],
            ].map(([label, value]) => (
              <Card key={label} className="p-4">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-xl font-semibold">{value}</dd>
              </Card>
            ))}
          </dl>
          {stats.sessions > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Presença calculada sobre {stats.sessions} sessões com lista de presença importada.{" "}
              <a href="#comparecimento" className="text-accent-strong underline underline-offset-2">
                Ver sessão por sessão
              </a>
            </p>
          )}
        </section>

        {rep.elections.map((e) => (
          <section key={e.id} aria-labelledby={`eleicao-${e.year}`}>
            <Card>
              <CardHeader>
                <CardTitle id={`eleicao-${e.year}`}>Eleição de {e.year}</CardTitle>
              </CardHeader>
              <CardContent>
                <ElectionFacts election={e} />
              </CardContent>
            </Card>
          </section>
        ))}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Canais oficiais</CardTitle>
            </CardHeader>
            <CardContent>
              {rep.contacts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum canal institucional verificado até agora.
                </p>
              ) : (
                <ul className="space-y-3">
                  {rep.contacts.map((c) => {
                    const href = contactHref(c.channel, c.value);
                    return (
                      <li key={c.id} className="text-sm">
                        <span className="font-medium">
                          {c.label ?? CONTACT_CHANNEL[c.channel]}:{" "}
                        </span>
                        {href ? (
                          <a
                            href={href}
                            className="break-all text-accent-strong underline"
                            {...(href.startsWith("https")
                              ? { target: "_blank", rel: "noopener noreferrer" }
                              : {})}
                          >
                            {c.value}
                          </a>
                        ) : (
                          <span className="break-all">{c.value}</span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          Verificado em {formatDate(c.verifiedAt)} ·{" "}
                          <SourceLink href={c.sourceUrl} label="fonte" />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Mandatos</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {rep.terms.map((t) => (
                  <li key={t.id} className="text-sm">
                    <span className="font-medium">{OFFICE_LABEL[t.office]}</span>{" "}
                    {t.isActive && <Badge tone="success">Em exercício</Badge>}
                    <span className="block text-muted-foreground">
                      {t.party ? `${t.party.acronym} · ` : ""}
                      {formatDay(t.startDate)} a {t.endDate ? formatDay(t.endDate) : "atual"}
                      {t.note ? ` · ${t.note}` : ""}
                    </span>
                    <SourceLink href={t.sourceUrl} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {rep.bio && (
          <section aria-labelledby="bio" className="max-w-3xl space-y-2">
            <h2 id="bio" className="section-title">
              Sobre
            </h2>
            <p className="whitespace-pre-line text-muted-foreground">{rep.bio}</p>
            {rep.bioSourceUrl && (
              <SourceLink href={rep.bioSourceUrl} label={bioSourceLabel(rep.bioSourceUrl)} />
            )}
          </section>
        )}

        <AttendanceSection summary={attendance.summary} rows={attendance.rows} />

        <section aria-labelledby="votos-title" id="votos" className="scroll-mt-20 space-y-4">
          <h2 id="votos-title" className="section-title">
            Como votou
          </h2>
          <nav aria-label="Filtrar votos" className="flex flex-wrap gap-2 text-sm">
            <Link
              href={qs({ voto: undefined, pagina: undefined })}
              aria-current={!choice ? "true" : undefined}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
            >
              Todos ({stats.totalVotes})
            </Link>
            {(Object.keys(VOTE_CHOICE) as VoteChoice[])
              .filter((k) => stats.votes[k])
              .map((k) => (
                <Link
                  key={k}
                  href={qs({ voto: k, pagina: undefined })}
                  aria-current={choice === k ? "true" : undefined}
                  className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
                >
                  {VOTE_CHOICE[k]} ({stats.votes[k]})
                </Link>
              ))}
          </nav>
          {votes.topics.length > 0 && (
            <form method="get" action={`${path}#votos`} className="flex flex-wrap gap-2">
              {choice && <input type="hidden" name="voto" value={choice} />}
              <label htmlFor="assunto" className="sr-only">
                Assunto
              </label>
              <select
                id="assunto"
                name="assunto"
                defaultValue={sp.assunto ?? ""}
                className="h-11 rounded-xl border border-border bg-surface px-3 text-sm"
              >
                <option value="">Todos os assuntos</option>
                {votes.topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <button
                type="submit"
                className="h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
              >
                Aplicar
              </button>
            </form>
          )}
          {votes.rows.length === 0 ? (
            <p className="text-muted-foreground">
              {stats.totalVotes === 0
                ? "Ainda não há votações publicadas para este representante."
                : "Nenhum voto com esses filtros."}
            </p>
          ) : (
            <ul className="row-list">
              {votes.rows.map((v) => (
                <li key={v.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/projetos-de-lei/${v.project.id}`}
                      className="font-medium hover:underline"
                    >
                      {projectTitle(v.project)}
                    </Link>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {v.project.summary}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(v.votedAt)}
                      {v.roundLabel ? ` · ${v.roundLabel}` : ""} ·{" "}
                      <SourceLink href={v.sourceUrl} label="registro oficial" />
                    </p>
                  </div>
                  <VoteBadge choice={v.choice} />
                </li>
              ))}
            </ul>
          )}
          {votes.pages > 1 && (
            <nav aria-label="Páginas de votos" className="flex items-center gap-3 text-sm">
              {page > 1 && <Link href={qs({ pagina: String(page - 1) })}>← Anteriores</Link>}
              <span className="text-muted-foreground">
                Página {page} de {votes.pages}
              </span>
              {page < votes.pages && (
                <Link href={qs({ pagina: String(page + 1) })}>Próximos →</Link>
              )}
            </nav>
          )}
        </section>

        <section aria-labelledby="autoria" className="space-y-3">
          <h2 id="autoria" className="section-title">
            Projetos de sua autoria
          </h2>
          {authored.length === 0 ? (
            <p className="text-muted-foreground">Nenhum projeto publicado com esta autoria.</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {authored.map((p) => (
                <li key={p.id}>
                  <Link href={`/projetos-de-lei/${p.id}`} className="group block h-full">
                    <Card className="h-full space-y-2 p-4 group-hover:border-accent">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{projectTitle(p)}</span>
                        <StageBadge stage={p.stage} />
                      </div>
                      <p className="line-clamp-3 text-sm text-muted-foreground">{p.summary}</p>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
