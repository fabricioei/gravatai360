import Link from "next/link";
import { prisma, type Prisma } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { StatusBadge } from "@/components/admin-status";
import { SourceLink } from "@/components/legislative";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Documentos" };

const PAGE = 30;

/** Documentos brutos guardados pelos coletores (com versões), para auditoria da origem de cada dado. */
export default async function AdminDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ fonte?: string; q?: string; pagina?: string }>;
}) {
  await requirePermission("sources.read", "/admin/documentos");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const sources = await prisma.publicSource.findMany({
    select: { id: true, slug: true, name: true, _count: { select: { documents: true } } },
    orderBy: { name: "asc" },
  });
  const source = sources.find((s) => s.slug === sp.fonte);
  const where: Prisma.SourceDocumentWhereInput = {
    ...(source ? { sourceId: source.id } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { externalId: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [docs, total] = await Promise.all([
    prisma.sourceDocument.findMany({
      where,
      select: {
        id: true,
        title: true,
        externalId: true,
        url: true,
        collectedAt: true,
        updatedAt: true,
        currentVersion: true,
        status: true,
        origin: true,
        source: { select: { name: true } },
        versions: {
          select: { version: true, collectedAt: true, diffSummary: true },
          orderBy: { version: "desc" },
          take: 5,
        },
      },
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
    prisma.sourceDocument.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (source) u.set("fonte", source.slug);
    if (q) u.set("q", q);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/admin/documentos?${s}` : "/admin/documentos";
  };
  const select = "h-10 rounded-lg border border-border bg-surface px-3 text-sm";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Documentos</h1>
      <p className="text-sm text-muted-foreground">
        Cada dado do portal nasce de um documento bruto coletado na fonte oficial. Quando a origem
        muda, o documento ganha uma nova versão e a anterior fica guardada.
      </p>
      <form method="get" className="flex flex-wrap gap-2" role="search">
        <label htmlFor="fonte" className="sr-only">
          Fonte
        </label>
        <select id="fonte" name="fonte" defaultValue={source?.slug ?? ""} className={select}>
          <option value="">Todas as fontes</option>
          {sources.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name} ({s._count.documents})
            </option>
          ))}
        </select>
        <label htmlFor="q" className="sr-only">
          Buscar
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Título ou identificador"
          className={`${select} min-w-0 flex-1 sm:max-w-xs`}
        />
        <button type="submit" className={`${select} font-medium hover:bg-muted`}>
          Filtrar
        </button>
      </form>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total.toLocaleString("pt-BR")} {total === 1 ? "documento" : "documentos"}
      </p>
      {docs.length === 0 ? (
        <p className="text-muted-foreground">Nenhum documento coletado com esses filtros.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {docs.map((d) => (
            <li key={d.id} className="space-y-1 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{d.title}</span>
                <StatusBadge status={d.status} />
                {d.origin === "DEMO" && (
                  <span className="text-xs font-semibold text-danger">DEMONSTRAÇÃO</span>
                )}
              </div>
              <p className="break-all font-mono text-xs text-muted-foreground">{d.externalId}</p>
              <p className="text-xs text-muted-foreground">
                {d.source.name} · versão {d.currentVersion} · coletado em{" "}
                {formatDateTime(d.collectedAt)} · atualizado em {formatDateTime(d.updatedAt)}
              </p>
              <SourceLink href={d.url} label="Abrir na fonte" />
              {d.versions.length > 1 && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-accent-strong">
                    Versões anteriores
                  </summary>
                  <ul className="mt-1 space-y-1 pl-4">
                    {d.versions.map((v) => (
                      <li key={v.version}>
                        v{v.version} · {formatDateTime(v.collectedAt)}
                        {v.diffSummary ? ` · ${v.diffSummary}` : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center gap-3 text-sm">
          {page > 1 && <Link href={link(page - 1)}>← Anteriores</Link>}
          <span className="text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages && <Link href={link(page + 1)}>Próximos →</Link>}
        </nav>
      )}
    </div>
  );
}
