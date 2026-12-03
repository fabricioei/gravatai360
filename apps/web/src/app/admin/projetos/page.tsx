import Link from "next/link";
import { prisma } from "@g360/database";
import { hasPermission, type EditorialStatus } from "@g360/shared";
import {
  BulkPublish,
  BulkResult,
  STATUS_FILTERS,
  StatusActions,
  StatusBadge,
} from "@/components/admin-status";
import { SourceLink, StageBadge, projectTitle } from "@/components/legislative";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { publishAllProjects, setProjectStatus } from "../legislativo-actions";

export const metadata = { title: "Projetos" };

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; lote?: string }>;
}) {
  const viewer = await requirePermission("content.edit", "/admin/projetos");
  const sp = await searchParams;
  const filter = STATUS_FILTERS.some((f) => f.value === sp.status) ? sp.status : "";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const m = await getMunicipality();
  const projects = m
    ? await prisma.legislativeProject.findMany({
        where: {
          municipalityId: m.id,
          ...(filter ? { status: filter as EditorialStatus } : {}),
          ...(q ? { summary: { contains: q, mode: "insensitive" } } : {}),
        },
        include: {
          authors: { select: { authorName: true } },
          _count: { select: { votes: true, documents: true } },
        },
        orderBy: [{ status: "asc" }, { year: "desc" }, { number: "desc" }],
        take: 100,
      })
    : [];
  const canPublish = hasPermission(viewer.roles, "content.publish");
  const pending =
    m && canPublish
      ? await prisma.legislativeProject.count({
          where: {
            municipalityId: m.id,
            status: "AWAITING_REVIEW",
            ...(q ? { summary: { contains: q, mode: "insensitive" } } : {}),
          },
        })
      : 0;
  const batch = /^\d{1,6}$/.test(sp.lote ?? "") ? Number(sp.lote) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="page-title">Projetos</h1>
        <Link href="/admin/importacao" className="text-sm font-medium text-accent-strong underline">
          Importar arquivo
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-2 text-sm">
          {STATUS_FILTERS.map((f) => (
            <Link
              key={f.value}
              href={f.value ? `/admin/projetos?status=${f.value}` : "/admin/projetos"}
              aria-current={filter === f.value ? "true" : undefined}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <form method="get" className="flex gap-2" role="search">
          {filter && <input type="hidden" name="status" value={filter} />}
          <label htmlFor="q" className="sr-only">
            Buscar na ementa
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Buscar na ementa"
            className="h-9 rounded-xl border border-border bg-surface px-3 text-sm"
          />
        </form>
      </div>
      {batch !== null && <BulkResult published={batch} />}
      {canPublish && (
        <BulkPublish
          count={pending}
          noun={pending === 1 ? "matéria" : "matérias"}
          action={publishAllProjects}
          note={q ? `Só entram as matérias que casam com a busca "${q}".` : undefined}
          extra={q ? { q } : undefined}
        />
      )}
      {projects.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum projeto {filter || q ? "com esses filtros" : "importado"}.
        </p>
      ) : (
        <ul className="row-list">
          {projects.map((p) => (
            <li key={p.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{projectTitle(p)}</span>
                <StatusBadge status={p.status} />
                <StageBadge stage={p.stage} />
                <span className="text-xs text-muted-foreground">v{p.version}</span>
              </div>
              <p className="text-sm">{p.summary}</p>
              <p className="text-xs text-muted-foreground">
                {p.authors.map((a) => a.authorName).join(", ") || "Sem autoria"} · {p._count.votes}{" "}
                votos · {p._count.documents} documentos ·{" "}
                <SourceLink href={p.sourceUrl} label="fonte" />
              </p>
              {canPublish && (
                <StatusActions
                  id={p.id}
                  status={p.status}
                  action={setProjectStatus}
                  label={projectTitle(p)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
