import type { Metadata } from "next";
import Link from "next/link";
import { LAW_VALIDITY, formatDay, lawValidity } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import {
  RepresentativeAvatar,
  SourceLink,
  StageBadge,
  TermLine,
  projectTitle,
} from "@/components/legislative";
import { ActivityRanking, parseActivityOrder } from "@/components/activity-ranking";
import { getActivityRanking, getPoliticsOverview, listActiveByOffice } from "@/lib/legislative";

export const metadata: Metadata = {
  title: "Prefeito, vereadores e Câmara",
  description:
    "Prefeito, vereadores, projetos de lei, votações e leis de Gravataí num só lugar, com os mesmos critérios de transparência para todos.",
};
export const dynamic = "force-dynamic";

function Section({
  id,
  title,
  href,
  hrefLabel,
  children,
}: {
  id: string;
  title: string;
  href: string;
  hrefLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <Link href={href} className="text-sm font-medium text-accent-strong underline">
          {hrefLabel}
        </Link>
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-border bg-surface p-4 text-sm text-muted-foreground">
    {children}
  </p>
);

export default async function PoliticsPage({
  searchParams,
}: {
  searchParams: Promise<{ atividade?: string }>;
}) {
  const { atividade } = await searchParams;
  const [executive, overview, activity] = await Promise.all([
    listActiveByOffice(["MAYOR", "VICE_MAYOR"]).catch(() => []),
    getPoliticsOverview().catch(() => null),
    getActivityRanking().catch(() => null),
  ]);
  const o = overview ?? {
    councilors: 0,
    projects: [],
    projectCount: 0,
    laws: [],
    lawCount: 0,
    decreeCount: 0,
    votes: [],
  };
  const pending = "Ainda não publicado. Só mostramos o que foi conferido na fonte oficial.";

  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Prefeito, vereadores e Câmara"
        description="Quem governa e quem legisla em Gravataí, o que está em discussão, como foi votado e o que virou lei. Cada informação leva à fonte oficial."
      />
      <div className="container-page space-y-12 py-8 sm:space-y-16 sm:py-12">
        <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-4">
          {[
            ["Vereadores em exercício", o.councilors, "/vereadores"],
            ["Projetos de lei", o.projectCount, "/projetos-de-lei"],
            ["Leis", o.lawCount, "/legislacao"],
            ["Decretos", o.decreeCount, "/legislacao?tipo=decretos"],
          ].map(([label, value, href]) => (
            <div
              key={label as string}
              className="border-border py-5 pr-5 [&:nth-child(-n+2)]:border-b [&:nth-child(even)]:border-l [&:nth-child(even)]:pl-5 sm:border-l sm:pl-5 sm:first:border-l-0 sm:first:pl-0 sm:[&:nth-child(-n+2)]:border-b-0"
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="stat-value">
                <Link href={href as string} className="hover:underline">
                  {(value as number).toLocaleString("pt-BR")}
                </Link>
              </dd>
            </div>
          ))}
        </dl>
        <p className="-mt-6 text-xs text-muted-foreground">
          Quantidades do que já foi revisado e publicado no portal, não o total existente na
          Prefeitura ou na Câmara.
        </p>

        {activity && (
          <ActivityRanking
            data={activity}
            order={parseActivityOrder(atividade)}
            basePath="/politica"
          />
        )}

        <Section id="executivo" title="Prefeitura" href="/prefeito" hrefLabel="Perfil do prefeito">
          {executive.length === 0 ? (
            <Empty>{pending}</Empty>
          ) : (
            <ul className="row-plain">
              {executive.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/representantes/${r.slug}`}
                    className="flex items-center gap-3 p-4 hover:bg-muted"
                  >
                    <RepresentativeAvatar name={r.ballotName} photoUrl={r.photoUrl} />
                    <span>
                      <span className="block font-medium">{r.ballotName}</span>
                      <span className="block text-sm text-muted-foreground">
                        {r.term.office === "MAYOR" ? "Prefeito(a)" : "Vice-prefeito(a)"} ·{" "}
                        <TermLine term={r.term} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          id="projetos"
          title="Projetos atualizados recentemente"
          href="/projetos-de-lei"
          hrefLabel="Todos os projetos"
        >
          {o.projects.length === 0 ? (
            <Empty>{pending}</Empty>
          ) : (
            <ul className="row-plain">
              {o.projects.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/projetos-de-lei/${p.id}`}
                    className="block space-y-1 p-4 hover:bg-muted"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{projectTitle(p)}</span>
                      <StageBadge stage={p.stage} />
                    </span>
                    <span className="line-clamp-2 block text-sm text-muted-foreground">
                      {p.summary}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          id="votacoes"
          title="Últimas votações"
          href="/vereadores"
          hrefLabel="Votos por vereador"
        >
          {o.votes.length === 0 ? (
            <Empty>{pending}</Empty>
          ) : (
            <ul className="row-plain">
              {o.votes.map((v) => (
                <li
                  key={`${v.project.id}-${v.votedAt.toISOString()}-${v.roundLabel}`}
                  className="space-y-1 p-4"
                >
                  <p className="text-xs text-muted-foreground">
                    {formatDay(v.votedAt)}
                    {v.roundLabel ? ` · ${v.roundLabel}` : ""}
                    {v.result ? ` · ${v.result}` : ""}
                  </p>
                  <Link
                    href={`/projetos-de-lei/${v.project.id}#votacoes`}
                    className="font-medium hover:underline"
                  >
                    {projectTitle(v.project)}
                  </Link>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{v.project.summary}</p>
                  <SourceLink href={v.sourceUrl} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          id="leis"
          title="Leis mais recentes"
          href="/legislacao"
          hrefLabel="Toda a legislação"
        >
          {o.laws.length === 0 ? (
            <Empty>{pending}</Empty>
          ) : (
            <ul className="row-plain">
              {o.laws.map((l) => (
                <li key={l.id} className="space-y-1 p-4">
                  <p className="font-medium">
                    {l.kind} nº {l.number}/{l.year}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {LAW_VALIDITY[lawValidity(l)]}
                    </span>
                  </p>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{l.summary}</p>
                  <SourceLink href={l.officialUrl} label="Texto oficial" />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
