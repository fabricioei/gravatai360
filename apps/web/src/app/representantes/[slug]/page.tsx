import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@g360/ui";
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
import { VOTE_COLOR } from "@/components/bill/scoreboard";
import { getViewer } from "@/lib/authz";
import {
  getRepresentativeProfile,
  isFollowing,
  listAuthoredProjects,
  listRepresentativeAttendance,
  listRepresentativeVotes,
} from "@/lib/legislative";
import { PageSection } from "@/components/page-layout";
import { shareMetadata } from "@/lib/share-cards";
import { ShareButton } from "@/components/bill/share-button";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

type Params = { slug: string };
type Search = { voto?: string; assunto?: string; pagina?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getRepresentativeProfile(slug).catch(() => null);
  if (!p) return { title: "Representante não encontrado" };
  const term = p.rep.terms.find((t) => t.isActive) ?? p.rep.terms[0];
  const office = term ? OFFICE_LABEL[term.office] : "Representante";
  const party = term?.party?.acronym ? ` (${term.party.acronym})` : "";
  const { stats } = p;
  const facts = [
    stats.sessions ? `presença em ${stats.present} de ${stats.sessions} sessões` : null,
    stats.totalVotes ? `${stats.totalVotes} votos registrados` : null,
    stats.authored ? `${stats.authored} projetos de autoria` : null,
  ].filter(Boolean);
  const title = `${p.rep.ballotName}${party}: como votou e presença`;
  const description = `${office} em Gravataí${party}${facts.length ? `: ${facts.join(", ")}` : ""}. Votos, presença, projetos e canais oficiais, com a fonte de cada informação.`;
  return {
    title,
    description,
    alternates: { canonical: `/representantes/${p.rep.slug}` },
    ...shareMetadata({
      title: `${p.rep.ballotName} · ${SITE.name}`,
      description,
      path: `/representantes/${p.rep.slug}`,
      image: `/representantes/${p.rep.slug}/imagem`,
      type: "profile",
    }),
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

  const rate = stats.sessions ? stats.present / stats.sessions : null;
  const voteKeys = (Object.keys(VOTE_CHOICE) as VoteChoice[]).filter((k) => stats.votes[k]);
  const sections = [
    { href: "#comparecimento", label: "Presença" },
    { href: "#votos", label: "Como votou" },
    { href: "#autoria", label: "Projetos" },
    { href: "#mandato", label: "Mandato e contatos" },
  ];

  return (
    <>
      {/* Abertura: quem é, cargo e mandato, e o resumo do mandato numa coluna separada por fio. */}
      <div className="container-page pt-6 sm:pt-10">
        <section aria-labelledby="perfil-nome" className="pt-2 sm:pt-4">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-0">
            <div data-reveal className="min-w-0">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
                <span className="inline-flex shrink-0 self-start rounded-full p-1 ring-1 ring-border sm:self-center">
                  <RepresentativeAvatar name={rep.ballotName} photoUrl={rep.photoUrl} size="xl" />
                </span>
                <div className="min-w-0">
                  {active && (
                    <div className="flex flex-wrap gap-2">
                      <span className="pill">{OFFICE_LABEL[active.office]}</span>
                      <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-[0.8125rem] font-medium text-muted-foreground">
                        {active.isActive ? "Em exercício" : "Fora do exercício"}
                      </span>
                    </div>
                  )}
                  <h1
                    id="perfil-nome"
                    className="mt-3 text-balance text-[2.5rem] font-semibold leading-[0.98] tracking-[-0.05em] sm:text-6xl"
                  >
                    {rep.ballotName}
                  </h1>
                  <p className="mt-3 text-[1.0625rem] text-muted-foreground">
                    {rep.fullName}
                    {active && (
                      <>
                        {" · "}
                        <TermLine term={active} />
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="mt-7 flex flex-wrap items-center gap-2">
                <FollowButton
                  targetType="REPRESENTATIVE"
                  targetId={rep.id}
                  following={following}
                  returnTo={path}
                  label={rep.ballotName}
                />
                <ShareButton
                  url={`${SITE.url}${path}`}
                  title={`${rep.ballotName} · ${SITE.name}`}
                  text={`Como ${rep.ballotName} votou e se foi às sessões da Câmara de Gravataí, com o registro oficial:`}
                  imageBase={`${path}/imagem`}
                />
                <a
                  href="#votos"
                  className="press inline-flex h-11 items-center rounded-full border border-border bg-surface px-5 text-[0.9375rem] font-medium hover:border-foreground/25"
                >
                  Ver como votou
                </a>
              </div>
              {rep.photoSourceUrl && (
                <p className="mt-4 text-xs">
                  <SourceLink href={rep.photoSourceUrl} label="Origem da foto" />
                </p>
              )}
            </div>

            <div
              data-reveal
              className="border-t border-border pt-8 lg:border-l lg:border-t-0 lg:py-2 lg:pl-12 lg:pt-2"
            >
              <h2 className="text-sm font-medium text-muted-foreground">Resumo do mandato</h2>
              <div className="mt-4 flex items-center gap-5">
                <PresenceRing rate={rate} />
                <div>
                  <p className="text-[2.5rem] font-semibold leading-none tabular-nums tracking-[-0.05em]">
                    {rate === null ? "—" : formatPercent(rate)}
                  </p>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {rate === null
                      ? "Sem lista de presença importada"
                      : `de presença em ${stats.sessions} ${stats.sessions === 1 ? "sessão" : "sessões"}`}
                  </p>
                </div>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-x-8">
                <div className="border-t border-border pt-4">
                  <dt className="text-xs text-muted-foreground">Votos registrados</dt>
                  <dd
                    className="mt-1 text-[1.75rem] font-semibold leading-none tabular-nums tracking-[-0.04em]"
                    data-count={stats.totalVotes}
                  >
                    {stats.totalVotes.toLocaleString("pt-BR")}
                  </dd>
                </div>
                <div className="border-t border-border pt-4">
                  <dt className="text-xs text-muted-foreground">Projetos como autor</dt>
                  <dd
                    className="mt-1 text-[1.75rem] font-semibold leading-none tabular-nums tracking-[-0.04em]"
                    data-count={stats.authored}
                  >
                    {stats.authored.toLocaleString("pt-BR")}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-muted-foreground">
                Último voto:{" "}
                <span className="font-medium text-foreground">
                  {stats.lastVoteAt ? formatDate(stats.lastVoteAt) : "sem registro"}
                </span>
              </p>
            </div>
          </div>
        </section>

        <nav
          aria-label="Seções do perfil"
          className="mt-10 overflow-x-auto border-y border-border py-3 [scrollbar-width:none]"
        >
          <ul className="flex gap-2">
            {sections.map((s) => (
              <li key={s.href} className="shrink-0">
                <a
                  href={s.href}
                  className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="container-page space-y-20 pb-16 pt-14 sm:space-y-28 sm:pt-20">
        {rep.bio && (
          <PageSection id="bio" label="Quem é" title="Sobre">
            <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-muted-foreground">
              {rep.bio}
            </p>
            {rep.bioSourceUrl && (
              <p className="mt-3">
                <SourceLink href={rep.bioSourceUrl} label={bioSourceLabel(rep.bioSourceUrl)} />
              </p>
            )}
          </PageSection>
        )}

        <AttendanceSection summary={attendance.summary} rows={attendance.rows} />

        <PageSection
          anchor="votos"
          id="votos-title"
          label="Votações"
          title="Como votou"
          description="Cada voto nominal publicado pela Câmara, com o registro oficial."
        >
          {voteKeys.length > 0 && stats.totalVotes > 0 && (
            <div className="mt-8 border-y border-border py-6 sm:py-8">
              <div
                className="flex h-3 gap-[3px] overflow-hidden rounded-full"
                role="img"
                aria-label={`Distribuição dos votos: ${voteKeys
                  .map((k) => `${VOTE_CHOICE[k]} ${stats.votes[k]}`)
                  .join(", ")}`}
              >
                {voteKeys.map((k) => (
                  <span
                    key={k}
                    data-grow
                    className={`h-full ${VOTE_COLOR[k]}`}
                    style={{ width: `${((stats.votes[k] ?? 0) / stats.totalVotes) * 100}%` }}
                  />
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
                {voteKeys.map((k) => (
                  <div key={k}>
                    <dt className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
                      <span className={`size-2 rounded-full ${VOTE_COLOR[k]}`} aria-hidden="true" />
                      {VOTE_PLURAL[k]}
                    </dt>
                    <dd className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.04em]">
                      {stats.votes[k]}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <nav aria-label="Filtrar votos" className="flex flex-wrap gap-2 text-sm">
              <Link
                href={qs({ voto: undefined, pagina: undefined })}
                aria-current={!choice ? "true" : undefined}
                className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 font-medium hover:bg-muted aria-[current]:border-foreground aria-[current]:bg-foreground aria-[current]:text-background"
              >
                Todos ({stats.totalVotes})
              </Link>
              {voteKeys.map((k) => (
                <Link
                  key={k}
                  href={qs({ voto: k, pagina: undefined })}
                  aria-current={choice === k ? "true" : undefined}
                  className="inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 font-medium hover:bg-muted aria-[current]:border-foreground aria-[current]:bg-foreground aria-[current]:text-background"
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
                  className="h-10 rounded-full border border-border bg-surface px-4 text-sm"
                >
                  <option value="">Todos os assuntos</option>
                  {votes.topics.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="h-10 rounded-full bg-foreground px-4 text-sm font-medium text-background hover:bg-foreground/85"
                >
                  Aplicar
                </button>
              </form>
            )}
          </div>
          {votes.rows.length === 0 ? (
            <p className="mt-6 text-muted-foreground">
              {stats.totalVotes === 0
                ? "Ainda não há votações publicadas para este representante."
                : "Nenhum voto com esses filtros."}
            </p>
          ) : (
            <ul data-stagger className="row-plain mt-6">
              {votes.rows.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-6"
                >
                  <span
                    className={`hidden size-2.5 shrink-0 rounded-full sm:block ${VOTE_COLOR[v.choice]}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/projetos-de-lei/${v.project.id}`}
                      className="text-lg font-semibold tracking-[-0.02em] hover:underline"
                    >
                      {projectTitle(v.project)}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-[0.9375rem] text-muted-foreground">
                      {v.project.summary}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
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
            <nav aria-label="Páginas de votos" className="mt-4 flex items-center gap-3 text-sm">
              {page > 1 && (
                <Link
                  href={qs({ pagina: String(page - 1) })}
                  className="inline-flex h-10 items-center rounded-full border border-border px-4 font-medium"
                >
                  ← Anteriores
                </Link>
              )}
              <span className="text-muted-foreground">
                Página {page} de {votes.pages}
              </span>
              {page < votes.pages && (
                <Link
                  href={qs({ pagina: String(page + 1) })}
                  className="inline-flex h-10 items-center rounded-full border border-border px-4 font-medium"
                >
                  Próximos →
                </Link>
              )}
            </nav>
          )}
        </PageSection>

        <PageSection
          anchor="autoria"
          id="autoria-title"
          label="Autoria"
          title="Projetos de sua autoria"
          description="Matérias apresentadas por este mandato e onde cada uma está agora."
        >
          {authored.length === 0 ? (
            <p className="mt-6 text-muted-foreground">Nenhum projeto publicado com esta autoria.</p>
          ) : (
            <ul
              data-stagger
              className="mt-8 grid grid-cols-1 gap-x-10 border-t border-border md:grid-cols-2 lg:grid-cols-3"
            >
              {authored.map((p) => (
                <li key={p.id} className="border-b border-border">
                  <Link
                    href={`/projetos-de-lei/${p.id}`}
                    className="group flex h-full min-h-44 flex-col py-6"
                  >
                    <span className="self-start">
                      <StageBadge stage={p.stage} />
                    </span>
                    <span className="mt-auto block pt-8 text-xl font-semibold tracking-[-0.03em] group-hover:underline">
                      {projectTitle(p)}
                    </span>
                    <span className="mt-1.5 line-clamp-3 block text-[0.9375rem] text-muted-foreground">
                      {p.summary}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PageSection>

        <PageSection
          anchor="mandato"
          id="mandato-title"
          label="Mandato"
          title="Mandato, eleição e contatos"
        >
          <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2">
            {rep.elections.map((e) => (
              <section
                key={e.id}
                aria-labelledby={`eleicao-${e.year}`}
                className="border-t border-border pt-6 lg:col-span-2"
              >
                <h3 id={`eleicao-${e.year}`} className="text-xl font-semibold tracking-[-0.03em]">
                  Eleição de {e.year}
                </h3>
                <div className="mt-4">
                  <ElectionFacts election={e} />
                </div>
              </section>
            ))}

            <div className="border-t border-border pt-6">
              <h3 className="text-xl font-semibold tracking-[-0.03em]">Canais oficiais</h3>
              {rep.contacts.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Nenhum canal institucional verificado até agora.
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {rep.contacts.map((c) => {
                    const href = contactHref(c.channel, c.value);
                    return (
                      <li key={c.id} className="text-[0.9375rem]">
                        <span className="block text-xs text-muted-foreground">
                          {c.label ?? CONTACT_CHANNEL[c.channel]}
                        </span>
                        {href ? (
                          <a
                            href={href}
                            className="break-all font-medium text-accent-strong underline underline-offset-2"
                            {...(href.startsWith("https")
                              ? { target: "_blank", rel: "noopener noreferrer" }
                              : {})}
                          >
                            {c.value}
                          </a>
                        ) : (
                          <span className="break-all font-medium">{c.value}</span>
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
            </div>

            <div className="border-t border-border pt-6">
              <h3 className="text-xl font-semibold tracking-[-0.03em]">Mandatos</h3>
              <ul className="mt-4 space-y-4">
                {rep.terms.map((t) => (
                  <li key={t.id} className="text-[0.9375rem]">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {OFFICE_LABEL[t.office]}
                      {t.isActive && <Badge tone="success">Em exercício</Badge>}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {t.party ? `${t.party.acronym} · ` : ""}
                      {formatDay(t.startDate)} a {t.endDate ? formatDay(t.endDate) : "atual"}
                      {t.note ? ` · ${t.note}` : ""}
                    </span>
                    <SourceLink href={t.sourceUrl} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </PageSection>
      </div>
    </>
  );
}

const VOTE_PLURAL: Record<VoteChoice, string> = {
  YES: "Favoráveis",
  NO: "Contrários",
  ABSTENTION: "Abstenções",
  ABSENT: "Ausências",
  IMPEDED: "Impedimentos",
  UNAVAILABLE: "Sem informação",
};

/** Título de seção do perfil: selo, título grande e uma linha de apoio. */
/** Anel de presença: o traço cobre a fração de sessões com presença registrada. */
function PresenceRing({ rate }: { rate: number | null }) {
  const r = 34;
  const c = 40;
  const f = rate === null ? 0 : Math.min(1, Math.max(0, rate));
  const a = -Math.PI / 2 + f * 2 * Math.PI;
  const x = (c + r * Math.cos(a)).toFixed(2);
  const y = (c + r * Math.sin(a)).toFixed(2);
  const d =
    f >= 0.999
      ? `M${c} ${c - r} A${r} ${r} 0 1 1 ${c - 0.01} ${c - r}`
      : `M${c} ${c - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}`;
  return (
    <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-hidden="true">
      <circle
        cx={c}
        cy={c}
        r={r}
        fill="none"
        strokeWidth="9"
        className="stroke-foreground/[0.07]"
      />
      {f > 0 && (
        <path
          d={d}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-accent-strong"
          data-draw="0.1"
        />
      )}
    </svg>
  );
}
