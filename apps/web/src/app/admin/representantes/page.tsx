import Link from "next/link";
import { prisma } from "@g360/database";
import { OFFICE_LABEL, hasPermission, type EditorialStatus } from "@g360/shared";
import { STATUS_FILTERS, StatusActions, StatusBadge } from "@/components/admin-status";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { setRepresentativeStatus } from "../legislativo-actions";

export const metadata = { title: "Representantes" };

export default async function AdminRepresentativesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const viewer = await requirePermission("content.edit", "/admin/representantes");
  const { status } = await searchParams;
  const filter = STATUS_FILTERS.some((f) => f.value === status) ? status : "";
  const m = await getMunicipality();
  const reps = m
    ? await prisma.representative.findMany({
        where: { municipalityId: m.id, ...(filter ? { status: filter as EditorialStatus } : {}) },
        include: {
          terms: { include: { party: true }, orderBy: { startDate: "desc" }, take: 1 },
          _count: { select: { contacts: true, votes: true } },
        },
        orderBy: [{ status: "asc" }, { ballotName: "asc" }],
        take: 200,
      })
    : [];
  const canPublish =
    hasPermission(viewer.roles, "representatives.manage") &&
    hasPermission(viewer.roles, "content.publish");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Representantes</h1>
        <Link href="/admin/importacao" className="text-sm font-medium text-accent-strong underline">
          Importar arquivo
        </Link>
      </div>
      <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-2 text-sm">
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/admin/representantes?status=${f.value}` : "/admin/representantes"}
            aria-current={filter === f.value ? "true" : undefined}
            className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {reps.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum representante {filter ? "nesta situação" : "cadastrado"}. Os dados entram pela
          importação manual, a partir das páginas oficiais da Câmara e da Prefeitura.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {reps.map((r) => {
            const t = r.terms[0];
            return (
              <li key={r.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/admin/representantes/${r.id}`}
                    className="font-medium hover:underline"
                  >
                    {r.ballotName}
                  </Link>{" "}
                  <StatusBadge status={r.status} />
                  <p className="text-sm text-muted-foreground">
                    {t
                      ? `${OFFICE_LABEL[t.office]}${t.party ? ` · ${t.party.acronym}` : ""}${t.isActive ? "" : " · fora do exercício"}`
                      : "Sem mandato"}
                    {` · ${r._count.contacts} contatos · ${r._count.votes} votos`}
                  </p>
                </div>
                {canPublish && (
                  <StatusActions
                    id={r.id}
                    status={r.status}
                    action={setRepresentativeStatus}
                    label={r.ballotName}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
