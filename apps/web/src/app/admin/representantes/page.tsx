import Link from "next/link";
import { prisma } from "@g360/database";
import { OFFICE_LABEL, hasPermission, type EditorialStatus } from "@g360/shared";
import {
  BulkPublish,
  BulkResult,
  STATUS_FILTERS,
  StatusActions,
  StatusBadge,
} from "@/components/admin-status";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { publishAllRepresentatives, setRepresentativeStatus } from "../legislativo-actions";

export const metadata = { title: "Representantes" };

export default async function AdminRepresentativesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; lote?: string; sem?: string; erro?: string }>;
}) {
  const viewer = await requirePermission("content.edit", "/admin/representantes");
  const { status, lote, sem, erro } = await searchParams;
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
  const pending =
    m && canPublish
      ? await prisma.representative.count({
          where: { municipalityId: m.id, status: "AWAITING_REVIEW", terms: { some: {} } },
        })
      : 0;
  const num = (v?: string) => (/^\d{1,6}$/.test(v ?? "") ? Number(v) : null);
  const batch = num(lote);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="page-title">Representantes</h1>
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
      {erro === "sem-mandato" && (
        <p role="alert" className="rounded-md border border-border bg-muted p-3 text-sm">
          Não publicado: o representante precisa de ao menos um mandato com fonte. Inclua o mandato
          pela importação manual e publique de novo.
        </p>
      )}
      {batch !== null && <BulkResult published={batch} skipped={num(sem) ?? 0} />}
      {canPublish && (
        <BulkPublish
          count={pending}
          noun={pending === 1 ? "representante" : "representantes"}
          action={publishAllRepresentatives}
          note="Quem não tem mandato com fonte fica de fora, como na publicação individual."
        />
      )}
      {reps.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum representante {filter ? "nesta situação" : "cadastrado"}. Os dados entram pela
          importação manual, a partir das páginas oficiais da Câmara e da Prefeitura.
        </p>
      ) : (
        <ul className="row-list">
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
                    blockPublish={t ? undefined : "Falta mandato com fonte para publicar."}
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
