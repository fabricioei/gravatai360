import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { SectionHead } from "@/components/section-head";
import { RegisterFab, ReportCard, ReportDashboard } from "@/components/meu-bairro";
import { ReportMap } from "@/components/report-map";
import { getNeighborhood, listReports, reportStats, type ReportListRow } from "@/lib/reports";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ bairro: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = await getNeighborhood((await params).bairro).catch(() => null);
  if (!n) return { title: "Bairro não encontrado" };
  const title = `${n.name}: Meu Bairro, Minha Voz`;
  const description = `Problemas registrados por moradores do bairro ${n.name}, em Gravataí, e o andamento de cada um até a solução confirmada.`;
  return {
    title,
    description,
    alternates: { canonical: `/meu-bairro/${n.slug}` },
    openGraph: { title: `${title} · Gravataí360`, description },
  };
}

function Block({
  id,
  title,
  description,
  rows,
  empty,
  more,
}: {
  id: string;
  title: string;
  description?: string;
  rows: ReportListRow[];
  empty: string;
  more?: { href: string; label: string };
}) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHead id={id} size="md" title={title} description={description} />
        {more && rows.length > 0 && (
          <Link href={more.href} className="text-sm font-medium underline underline-offset-2">
            {more.label}
          </Link>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="panel p-6 text-muted-foreground">{empty}</p>
      ) : (
        <ul data-stagger className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id}>
              <ReportCard r={r} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function NeighborhoodReportsPage({ params }: Props) {
  const slug = (await params).bairro;
  const n = await getNeighborhood(slug);
  if (!n) notFound();
  const f = { neighborhoodSlug: n.slug };
  const empty = { rows: [] as ReportListRow[], total: 0, pages: 1 };
  const [stats, recent, supported, resolved] = await Promise.all([
    reportStats(f).catch(() => null),
    listReports({ ...f, order: "recentes", page: 1, pageSize: 6 }).catch(() => empty),
    listReports({ ...f, order: "apoios", page: 1, pageSize: 4, supported: true }).catch(
      () => empty,
    ),
    listReports({ ...f, status: "resolvidas", order: "solucao", page: 1, pageSize: 6 }).catch(
      () => empty,
    ),
  ]);
  const newHref = `/meu-bairro/novo?bairro=${n.slug}`;
  const listHref = `/meu-bairro?bairro=${n.slug}#ocorrencias`;

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="mesh -z-10 opacity-50" />
        <div className="container-page pb-6 pt-6 sm:pb-10 sm:pt-12">
          <Link
            href="/meu-bairro"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Meu Bairro, Minha Voz
          </Link>
          <p className="pill mt-4">Bairro de Gravataí</p>
          <h1
            data-reveal
            className="mt-4 max-w-[18ch] text-balance text-[2.5rem] font-semibold leading-[1] tracking-[-0.05em] sm:text-6xl"
          >
            {n.name}
          </h1>
          <p className="mt-4 max-w-[52ch] text-pretty text-lg leading-relaxed text-muted-foreground">
            O que os moradores do {n.name} mostraram, quem foi acionado e o que já foi resolvido.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={newHref}
              className="press inline-flex h-14 items-center gap-2 rounded-full bg-primary px-7 text-base font-semibold text-primary-foreground shadow-[var(--shadow-soft)] transition-colors hover:bg-primary/85"
            >
              <Plus className="size-5" aria-hidden="true" />
              Registrar um problema aqui
            </Link>
          </div>
        </div>
      </section>

      <div className="container-page space-y-12 pb-28 pt-6 sm:space-y-16 sm:pb-16">
        <section aria-labelledby="painel" className="space-y-5">
          <SectionHead
            id="painel"
            label="Indicadores do bairro"
            title="Situação das ocorrências"
            description={
              <>
                Calculado agora, só com ocorrências validadas.{" "}
                <Link href="/meu-bairro/metodologia" className="underline underline-offset-2">
                  Como calculamos
                </Link>
              </>
            }
          />
          {stats ? (
            <ReportDashboard stats={stats} />
          ) : (
            <p className="text-muted-foreground">Indicadores indisponíveis no momento.</p>
          )}
        </section>

        <section aria-labelledby="mapa" className="space-y-4">
          <SectionHead id="mapa" size="md" title="Mapa do bairro" />
          <ReportMap
            query={`bairro=${n.slug}`}
            outline={n.boundary}
            height="min(60vh, 460px)"
            label={`Mapa das ocorrências do bairro ${n.name}`}
          />
          {!n.boundary && (
            <p className="text-sm text-muted-foreground">
              O contorno oficial deste bairro ainda não foi carregado. O mapa mostra só os pontos.
            </p>
          )}
        </section>

        <Block
          id="recentes"
          title="Mais recentes"
          rows={recent.rows}
          empty={`Nenhuma ocorrência publicada no ${n.name} até agora.`}
          more={
            recent.total > recent.rows.length
              ? { href: listHref, label: `Ver todas as ${recent.total}` }
              : undefined
          }
        />
        <Block
          id="apoiadas"
          title="Mais apoiadas"
          description="Moradores que marcaram “Esse problema também me afeta”."
          rows={supported.rows}
          empty="Nenhuma ocorrência do bairro recebeu apoio ainda."
        />
        <Block
          id="melhorias"
          title="Histórico de melhorias"
          description="Ocorrências com a solução confirmada no local, da mais recente para a mais antiga."
          rows={resolved.rows}
          empty="Nenhuma solução confirmada no bairro até agora."
          more={
            resolved.total > resolved.rows.length
              ? {
                  href: `/meu-bairro?bairro=${n.slug}&situacao=resolvidas#ocorrencias`,
                  label: `Ver todas as ${resolved.total}`,
                }
              : undefined
          }
        />

        {n.sourceUrl &&
          (n.sourceUrl.includes("openstreetmap.org") ? (
            <p className="text-sm text-muted-foreground">
              Limites aproximados do OpenStreetMap (não oficial), enquanto a Prefeitura não publica
              o mapa oficial dos bairros. ©{" "}
              <a href={n.sourceUrl} className="underline underline-offset-2" rel="noreferrer">
                colaboradores do OpenStreetMap
              </a>
              , dados sob a licença ODbL.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Limites do bairro conforme a{" "}
              <a href={n.sourceUrl} className="underline underline-offset-2" rel="noreferrer">
                fonte oficial
              </a>
              .
            </p>
          ))}
      </div>
      <RegisterFab href={newHref} />
    </>
  );
}
