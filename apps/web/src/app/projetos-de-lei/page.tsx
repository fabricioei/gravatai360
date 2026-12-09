import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { BILL_STAGE, formatDay } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { AwaitingData, StageBadge, projectTitle } from "@/components/legislative";
import { listProjects } from "@/lib/legislative";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("projetos-de-lei", {
  title: "Projetos de lei",
  description:
    "Projetos em tramitação na Câmara de Gravataí, com autoria, situação, votos e o documento oficial.",
});
export const dynamic = "force-dynamic";

type Search = { q?: string; situacao?: string; ano?: string; assunto?: string; pagina?: string };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const stage = sp.situacao && sp.situacao in BILL_STAGE ? sp.situacao : undefined;
  const year = Number(sp.ano) || undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const data = await listProjects({ q, stage, year, topic: sp.assunto?.slice(0, 60), page }).catch(
    () => ({ rows: [], total: 0, pages: 1, years: [] as number[], topics: [] as string[] }),
  );
  const hasFilters = Boolean(q || stage || year || sp.assunto);
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (stage) u.set("situacao", stage);
    if (year) u.set("ano", String(year));
    if (sp.assunto) u.set("assunto", sp.assunto);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/projetos-de-lei?${s}` : "/projetos-de-lei";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";

  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Projetos de lei"
        description="O que está em discussão na Câmara: quem propôs, em que etapa está, como cada vereador votou e o link para o documento oficial."
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        {data.total === 0 && !hasFilters ? (
          <AwaitingData what="projetos" source="Câmara Municipal de Gravataí" />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={data.total}
                    noun={data.total === 1 ? "projeto" : "projetos"}
                  />
                  <form method="get" className="panel flex flex-wrap gap-2 p-3" role="search">
                    <label htmlFor="q" className="sr-only">
                      Buscar projeto
                    </label>
                    <input
                      id="q"
                      name="q"
                      defaultValue={q}
                      placeholder="Ementa, número ou autor"
                      className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm sm:max-w-sm"
                    />
                    <label htmlFor="situacao" className="sr-only">
                      Situação
                    </label>
                    <select
                      id="situacao"
                      name="situacao"
                      defaultValue={stage ?? ""}
                      className={select}
                    >
                      <option value="">Todas as situações</option>
                      {Object.entries(BILL_STAGE).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="ano" className="sr-only">
                      Ano
                    </label>
                    <select id="ano" name="ano" defaultValue={year ?? ""} className={select}>
                      <option value="">Todos os anos</option>
                      {data.years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                    {data.topics.length > 0 && (
                      <>
                        <label htmlFor="assunto" className="sr-only">
                          Assunto
                        </label>
                        <select
                          id="assunto"
                          name="assunto"
                          defaultValue={sp.assunto ?? ""}
                          className={select}
                        >
                          <option value="">Todos os assuntos</option>
                          {data.topics.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </>
                    )}
                    <button
                      type="submit"
                      className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
                    >
                      Filtrar
                    </button>
                  </form>
                </>
              }
            >
              <ul className="record-plain">
                {data.rows.map((p) => (
                  <li key={p.id}>
                    <Link href={`/projetos-de-lei/${p.id}`} className="group block">
                      <Card className="space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">{projectTitle(p)}</span>
                          <StageBadge stage={p.stage} />
                        </div>
                        <p className="line-clamp-3 text-sm">{p.summary}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.authors.map((a) => a.authorName).join(", ") || "Autoria não informada"}
                          {p.filedAt ? ` · apresentado em ${formatDay(p.filedAt)}` : ""}
                        </p>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
              {data.rows.length === 0 && (
                <p className="text-muted-foreground">
                  Nenhum projeto encontrado com esses filtros.
                </p>
              )}
              {data.pages > 1 && (
                <nav aria-label="Páginas" className="flex items-center gap-3 text-sm">
                  {page > 1 && <Link href={link(page - 1)}>← Anteriores</Link>}
                  <span className="text-muted-foreground">
                    Página {page} de {data.pages}
                  </span>
                  {page < data.pages && <Link href={link(page + 1)}>Próximos →</Link>}
                </nav>
              )}
            </ListLayout>
          </>
        )}
      </div>
    </>
  );
}
