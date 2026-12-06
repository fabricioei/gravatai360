import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import { IDEA_CATEGORIES, IDEA_STATUS, formatDate } from "@g360/shared";
import { PageHeader, headerButton } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { Pager } from "@/components/procurement";
import { listIdeas, publicName } from "@/lib/participation";

export const metadata: Metadata = {
  title: "Ideias para Gravataí",
  description: "Propostas de cidadãos para a cidade, com apoios e acompanhamento.",
};
export const dynamic = "force-dynamic";

export default async function IdeasPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; ordem?: string; pagina?: string }>;
}) {
  const sp = await searchParams;
  const category = (IDEA_CATEGORIES as readonly string[]).includes(sp.categoria ?? "")
    ? sp.categoria
    : undefined;
  const order = sp.ordem === "apoios" ? "apoios" : "recentes";
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const data = await listIdeas({ category, order, page }).catch(() => ({
    rows: [],
    total: 0,
    pages: 1,
  }));
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (category) u.set("categoria", category);
    if (order === "apoios") u.set("ordem", "apoios");
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/ideias?${s}` : "/ideias";
  };
  const select =
    "h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm";
  return (
    <>
      <PageHeader
        eyebrow="Participação"
        title="Ideias para Gravataí"
        description="Propostas de quem vive a cidade. As mais apoiadas são levadas ao poder público pela equipe, e o andamento fica registrado aqui."
        actions={
          <Link href="/ideias/nova" className={headerButton.solid}>
            Enviar uma ideia
          </Link>
        }
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        <ListLayout
          aside={
            <>
              <ResultCount
                value={data.total}
                noun={data.total === 1 ? "ideia publicada" : "ideias publicadas"}
              />
              <form method="get" className="panel flex flex-wrap gap-2 p-3">
                <label htmlFor="categoria" className="sr-only">
                  Categoria
                </label>
                <select
                  id="categoria"
                  name="categoria"
                  defaultValue={category ?? ""}
                  className={select}
                >
                  <option value="">Todas as categorias</option>
                  {IDEA_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <label htmlFor="ordem" className="sr-only">
                  Ordem
                </label>
                <select id="ordem" name="ordem" defaultValue={order} className={select}>
                  <option value="recentes">Mais recentes</option>
                  <option value="apoios">Mais apoiadas</option>
                </select>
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
          {data.total === 0 && (
            <p className="text-muted-foreground">
              Ainda não há ideias publicadas{category ? " nesta categoria" : ""}. Que tal enviar a
              primeira?
            </p>
          )}
          <ul className="record-plain">
            {data.rows.map((i) => (
              <li key={i.id}>
                <Link href={`/ideias/${i.id}`} className="group block">
                  <Card className="space-y-2 p-4 group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{i.title}</span>
                      <Badge>{IDEA_STATUS[i.status]}</Badge>
                    </div>
                    <p className="line-clamp-2 text-sm">{i.proposal}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.category} · por {publicName(i.user.name)} em {formatDate(i.createdAt)} ·{" "}
                      {i._count.supports} {i._count.supports === 1 ? "apoio" : "apoios"}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} pages={data.pages} href={link} noun="ideias" />
        </ListLayout>
      </div>
    </>
  );
}
