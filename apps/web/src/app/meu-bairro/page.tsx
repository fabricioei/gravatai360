import type { Metadata } from "next";
import Link from "next/link";
import { CityPhotoFigure } from "@/components/city-photo";
import { BadgeCheck, Camera, List, Map as MapIcon, Megaphone, Plus } from "lucide-react";
import { REPORT_PERIODS, REPORT_STATUS_FILTER } from "@g360/shared";
import { Pager } from "@/components/procurement";
import { SectionHead } from "@/components/section-head";
import {
  RegisterFab,
  ReportCard,
  ReportDashboard,
  ReportFiltersForm,
  SLOGAN,
} from "@/components/meu-bairro";
import { CategoryIcon } from "@/components/report-icon";
import { ReportMap } from "@/components/report-map";
import {
  listCategories,
  listNeighborhoods,
  listReports,
  parseReportFilters,
  reportStats,
  type ReportFilters,
} from "@/lib/reports";

export const metadata: Metadata = {
  title: "Meu Bairro, Minha Voz",
  description: `${SLOGAN} Registre problemas de Gravataí com foto e localização e acompanhe até a solução confirmada.`,
  alternates: { canonical: "/meu-bairro" },
  openGraph: { title: "Meu Bairro, Minha Voz · Gravataí360", description: SLOGAN },
};
export const dynamic = "force-dynamic";

const STEPS = [
  {
    icon: Camera,
    title: "Você mostra o problema",
    text: "Foto, local e uma frase. Leva menos de um minuto, e você pode ficar anônimo no site.",
  },
  {
    icon: Megaphone,
    title: "A cidade acompanha",
    text: "A equipe confere, publica e encaminha. Cada passo aparece na linha do tempo, com data.",
  },
  {
    icon: BadgeCheck,
    title: "Os representantes respondem",
    text: "Resposta não é solução: só marcamos resolvido quando a melhoria é confirmada no local.",
  },
];

function filterQuery(f: ReportFilters) {
  const u = new URLSearchParams();
  if (f.period) u.set("periodo", f.period);
  if (f.neighborhoodSlug) u.set("bairro", f.neighborhoodSlug);
  if (f.categorySlug) u.set("categoria", f.categorySlug);
  if (f.status) u.set("situacao", f.status);
  return u.toString();
}

function filterHref(f: ReportFilters, order: string, page: number, view = "lista") {
  const u = new URLSearchParams();
  if (f.period) u.set("periodo", f.period);
  if (f.neighborhoodSlug) u.set("bairro", f.neighborhoodSlug);
  if (f.categorySlug) u.set("categoria", f.categorySlug);
  if (f.status) u.set("situacao", f.status);
  if (order === "apoios") u.set("ordem", "apoios");
  if (page > 1) u.set("pagina", String(page));
  if (view === "mapa") u.set("visao", "mapa");
  const s = u.toString();
  return s ? `/meu-bairro?${s}#ocorrencias` : "/meu-bairro#ocorrencias";
}

export default async function NeighborhoodPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const filters = parseReportFilters(sp);
  const order = sp.ordem === "apoios" ? "apoios" : "recentes";
  const view = sp.visao === "mapa" ? "mapa" : "lista";
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const [categories, neighborhoods, stats, data] = await Promise.all([
    listCategories({ activeOnly: true }).catch(() => []),
    listNeighborhoods().catch(() => []),
    reportStats(filters).catch(() => null),
    listReports({ ...filters, order, page }).catch(() => ({ rows: [], total: 0, pages: 1 })),
  ]);
  const filtered = Boolean(
    filters.period || filters.neighborhoodSlug || filters.categorySlug || filters.status,
  );
  const scope = [
    filters.period ? REPORT_PERIODS[filters.period].label.toLowerCase() : null,
    filters.neighborhoodSlug
      ? neighborhoods.find((n) => n.slug === filters.neighborhoodSlug)?.name
      : null,
    filters.categorySlug ? categories.find((c) => c.slug === filters.categorySlug)?.name : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <section>
        <div className="container-page pb-6 pt-8 sm:pb-10 sm:pt-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            <div>
              <p className="pill">Participação cidadã</p>
              <h1
                data-reveal
                className="mt-5 max-w-[16ch] text-balance text-[2.5rem] font-semibold leading-[1] tracking-[-0.05em] sm:text-6xl lg:text-[4.5rem]"
              >
                Meu Bairro, <span className="text-gradient">Minha Voz</span>
              </h1>
              <p className="mt-5 max-w-[46ch] text-pretty text-lg leading-relaxed text-muted-foreground sm:text-xl">
                {SLOGAN}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/meu-bairro/novo"
                  className="press inline-flex h-14 items-center gap-2 rounded-full bg-primary px-7 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/85"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Registrar um problema
                </Link>
                <Link
                  href="#ocorrencias"
                  className="press inline-flex h-14 items-center rounded-full border border-border bg-surface px-6 text-base font-medium transition-colors hover:bg-muted"
                >
                  Ver ocorrências
                </Link>
              </div>
            </div>
            <CityPhotoFigure
              name="praca"
              sizes="(min-width: 64rem) 40vw, 100vw"
              className="hidden lg:block"
            />
          </div>
          <ol data-stagger className="mt-12 grid grid-cols-1 gap-x-10 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-border py-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent-strong">
                    <s.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-muted-foreground">Passo {i + 1}</span>
                </div>
                <p className="mt-3 font-semibold tracking-[-0.01em]">{s.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="container-page space-y-12 pb-28 pt-6 sm:space-y-16 sm:pb-16">
        <section aria-labelledby="painel" className="space-y-5">
          <SectionHead
            id="painel"
            label="Painel da cidade"
            title="O que os moradores estão mostrando"
            description={
              <>
                Números calculados agora, direto do banco, só com ocorrências validadas
                {scope ? ` (${scope})` : ""}.{" "}
                <Link href="/meu-bairro/metodologia" className="underline underline-offset-2">
                  Como calculamos
                </Link>
              </>
            }
          />
          <ReportFiltersForm
            action="/meu-bairro"
            filters={filters}
            categories={categories}
            neighborhoods={neighborhoods}
            order={order}
          />
          {stats ? (
            <ReportDashboard stats={stats} />
          ) : (
            <p className="text-muted-foreground">Indicadores indisponíveis no momento.</p>
          )}
        </section>

        {categories.length > 0 && (
          <nav aria-label="Categorias" className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">Ver por categoria</h2>
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {categories.map((c) => {
                const active = filters.categorySlug === c.slug;
                return (
                  <li key={c.slug} className="shrink-0">
                    <Link
                      href={filterHref(
                        { ...filters, categorySlug: active ? undefined : c.slug },
                        order,
                        1,
                      )}
                      aria-current={active ? "true" : undefined}
                      className={`press inline-flex h-11 items-center gap-2 rounded-full border pl-1.5 pr-4 text-sm font-medium transition-colors ${active ? "border-foreground bg-foreground text-background" : "border-border bg-surface hover:bg-muted"}`}
                    >
                      <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                      {c.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        <section id="ocorrencias" aria-labelledby="lista" className="scroll-mt-24 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHead
              id="lista"
              size="md"
              title={filters.status ? REPORT_STATUS_FILTER[filters.status].label : "Ocorrências"}
            />
            <div className="flex flex-wrap gap-2">
              <div
                className="flex gap-1 rounded-full bg-muted p-1 text-sm"
                role="group"
                aria-label="Ver em"
              >
                {(["lista", "mapa"] as const).map((v) => (
                  <Link
                    key={v}
                    href={filterHref(filters, order, 1, v)}
                    aria-current={view === v ? "true" : undefined}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 font-medium ${view === v ? "bg-surface text-foreground ring-1 ring-border" : "text-muted-foreground"}`}
                  >
                    {v === "lista" ? (
                      <List className="size-4" aria-hidden="true" />
                    ) : (
                      <MapIcon className="size-4" aria-hidden="true" />
                    )}
                    {v === "lista" ? "Lista" : "Mapa"}
                  </Link>
                ))}
              </div>
              {view === "lista" && (
                <div
                  className="flex gap-1 rounded-full bg-muted p-1 text-sm"
                  role="group"
                  aria-label="Ordem"
                >
                  {(["recentes", "apoios"] as const).map((o) => (
                    <Link
                      key={o}
                      href={filterHref(filters, o, 1)}
                      aria-current={order === o ? "true" : undefined}
                      className={`inline-flex h-10 items-center rounded-full px-4 font-medium ${order === o ? "bg-surface text-foreground ring-1 ring-border" : "text-muted-foreground"}`}
                    >
                      {o === "recentes" ? "Mais recentes" : "Mais apoiadas"}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {data.total.toLocaleString("pt-BR")}{" "}
            {data.total === 1 ? "ocorrência publicada" : "ocorrências publicadas"}
            {filtered ? " com estes filtros" : ""}
          </p>
          {view === "mapa" ? (
            <ReportMap query={filterQuery(filters)} />
          ) : (
            <>
              {data.total === 0 && (
                <div className="border-y border-border py-6">
                  <p className="font-semibold">
                    {filtered
                      ? "Nenhuma ocorrência com estes filtros."
                      : "Nenhuma ocorrência publicada até agora."}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Viu um problema na sua rua? Registre: a equipe confere e publica.
                  </p>
                </div>
              )}
              <ul
                data-stagger
                className="grid grid-cols-1 gap-x-10 border-t border-border md:grid-cols-2"
              >
                {data.rows.map((r) => (
                  <li key={r.id} className="border-b border-border">
                    <ReportCard r={r} />
                  </li>
                ))}
              </ul>
              <Pager
                page={page}
                pages={data.pages}
                href={(p) => filterHref(filters, order, p)}
                noun="ocorrências"
              />
            </>
          )}
        </section>

        {neighborhoods.length > 0 && (
          <nav aria-labelledby="bairros" className="space-y-3">
            <h2 id="bairros" className="text-sm font-medium text-muted-foreground">
              Página de cada bairro
            </h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {neighborhoods.map((n) => (
                <li key={n.slug}>
                  <Link
                    href={`/meu-bairro/${n.slug}`}
                    className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
                  >
                    {n.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <p className="text-sm text-muted-foreground">
          Registrar aqui não abre protocolo na Prefeitura. A equipe do Gravataí360 encaminha aos
          canais oficiais e mostra o andamento. Em emergência, ligue para a Defesa Civil (199) ou os
          Bombeiros (193).
        </p>
      </div>
      <RegisterFab />
    </>
  );
}
