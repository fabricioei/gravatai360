import Link from "next/link";
import { prisma } from "@g360/database";
import { hasPermission, type EditorialStatus } from "@g360/shared";
import { STATUS_FILTERS, StatusActions, StatusBadge } from "@/components/admin-status";
import { SourceLink } from "@/components/legislative";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { setLawStatus } from "../legislativo-actions";

export const metadata = { title: "Leis e decretos" };

export default async function AdminLawsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const viewer = await requirePermission("content.edit", "/admin/leis");
  const sp = await searchParams;
  const filter = STATUS_FILTERS.some((f) => f.value === sp.status) ? sp.status : "";
  const m = await getMunicipality();
  const where = m
    ? { municipalityId: m.id, ...(filter ? { status: filter as EditorialStatus } : {}) }
    : null;
  const [laws, decrees] = where
    ? await Promise.all([
        prisma.law.findMany({
          where,
          include: { project: { select: { kind: true, number: true, year: true } } },
          orderBy: [{ status: "asc" }, { year: "desc" }, { number: "desc" }],
          take: 100,
        }),
        prisma.decree.findMany({
          where,
          orderBy: [{ status: "asc" }, { year: "desc" }, { number: "desc" }],
          take: 100,
        }),
      ])
    : [[], []];
  const canPublish = hasPermission(viewer.roles, "content.publish");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Leis e decretos</h1>
        <Link href="/admin/importacao" className="text-sm font-medium text-accent-strong underline">
          Importar arquivo
        </Link>
      </div>
      <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-2 text-sm">
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/admin/leis?status=${f.value}` : "/admin/leis"}
            aria-current={filter === f.value ? "true" : undefined}
            className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="leis" className="space-y-2">
        <h2 id="leis" className="text-lg font-semibold">
          Leis
        </h2>
        {laws.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhuma lei {filter ? "com esse filtro" : "importada"}.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {laws.map((l) => {
              const label = `${l.kind} nº ${l.number}/${l.year}`;
              return (
                <li key={l.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{label}</span>
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="text-sm">{l.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.project
                      ? `Projeto de origem: ${l.project.kind} ${l.project.number}/${l.project.year} · `
                      : ""}
                    <SourceLink href={l.officialUrl} label="texto oficial" />
                  </p>
                  {canPublish && (
                    <StatusActions
                      id={l.id}
                      status={l.status}
                      action={setLawStatus}
                      label={label}
                      extra={{ kind: "law" }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="decretos" className="space-y-2">
        <h2 id="decretos" className="text-lg font-semibold">
          Decretos
        </h2>
        {decrees.length === 0 ? (
          <p className="text-muted-foreground">
            Nenhum decreto {filter ? "com esse filtro" : "importado"}.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {decrees.map((d) => {
              const label = `Decreto nº ${d.number}/${d.year}`;
              return (
                <li key={d.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{label}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="text-sm">{d.summary}</p>
                  <SourceLink href={d.officialUrl} label="texto oficial" />
                  {canPublish && (
                    <StatusActions
                      id={d.id}
                      status={d.status}
                      action={setLawStatus}
                      label={label}
                      extra={{ kind: "decree" }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
