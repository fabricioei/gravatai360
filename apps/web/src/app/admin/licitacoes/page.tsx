import Link from "next/link";
import { prisma, type Prisma } from "@g360/database";
import { MODALITY_LABEL, formatDay, hasPermission, type EditorialStatus } from "@g360/shared";
import { StatusActions, StatusBadge } from "@/components/admin-status";
import { SourceLink } from "@/components/legislative";
import { formatMoney } from "@/components/rreo";
import { requirePermission } from "@/lib/authz";
import { getMunicipality } from "@/lib/data";
import { formatPct, formatUnitPrice } from "@/components/price-alerts";
import { setPriceReview, setProcurementEditorial } from "../licitacoes-actions";

export const metadata = { title: "Licitações e contratos" };

const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "VISIBLE", label: "No site" },
  { value: "AWAITING_REVIEW", label: "Fora do ar para revisão" },
  { value: "IMPORTED", label: "Reprovados nas verificações" },
  { value: "ARCHIVED", label: "Arquivados" },
];
const VISIBLE: EditorialStatus[] = ["VALIDATED", "PUBLISHED", "CORRECTED"];

export default async function AdminProcurementPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; tipo?: string; q?: string }>;
}) {
  const viewer = await requirePermission("content.edit", "/admin/licitacoes");
  const sp = await searchParams;
  const filter = FILTERS.some((f) => f.value === sp.status) ? sp.status! : "";
  const tab =
    sp.tipo === "contratos" ? "contratos" : sp.tipo === "precos" ? "precos" : "licitacoes";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const m = await getMunicipality();
  const editorial: Prisma.EnumEditorialStatusFilter | undefined = !filter
    ? undefined
    : filter === "VISIBLE"
      ? { in: VISIBLE }
      : filter === "IMPORTED"
        ? { in: ["IMPORTED", "VALIDATING"] }
        : { equals: filter as EditorialStatus };
  const textQ = q ? { object: { contains: q, mode: "insensitive" as const } } : {};
  const [procurements, contracts] = m
    ? await Promise.all([
        tab === "licitacoes"
          ? prisma.procurement.findMany({
              where: { municipalityId: m.id, ...(editorial ? { editorial } : {}), ...textQ },
              select: {
                id: true,
                modality: true,
                processNumber: true,
                object: true,
                publishedAt: true,
                estimatedValue: true,
                editorial: true,
                origin: true,
                sourceUrl: true,
              },
              orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }],
              take: 50,
            })
          : [],
        tab === "contratos"
          ? prisma.contract.findMany({
              where: { municipalityId: m.id, ...(editorial ? { editorial } : {}), ...textQ },
              select: {
                id: true,
                number: true,
                object: true,
                signedAt: true,
                value: true,
                editorial: true,
                origin: true,
                sourceUrl: true,
              },
              orderBy: [{ signedAt: { sort: "desc", nulls: "last" } }],
              take: 50,
            })
          : [],
      ])
    : [[], []];
  const priceItems =
    m && tab === "precos"
      ? await prisma.procurementItem.findMany({
          where: {
            priceStatus: "ABOVE",
            procurement: { municipalityId: m.id },
            ...(q ? { description: { contains: q, mode: "insensitive" as const } } : {}),
          },
          select: {
            id: true,
            description: true,
            unit: true,
            awardedUnit: true,
            pricePct: true,
            priceReview: true,
            priceReviewNote: true,
            priceReference: { select: { median: true, sampleCount: true, agencyCount: true } },
            procurement: { select: { id: true, processNumber: true, modality: true } },
          },
          orderBy: [{ pricePct: "desc" }],
          take: 50,
        })
      : [];
  const canPublish = hasPermission(viewer.roles, "content.publish");
  const href = (o: { status?: string; tipo?: string }) => {
    const u = new URLSearchParams();
    const t = o.tipo ?? tab;
    if (t !== "licitacoes") u.set("tipo", t);
    const s = o.status ?? filter;
    if (s) u.set("status", s);
    if (q) u.set("q", q);
    const str = u.toString();
    return str ? `/admin/licitacoes?${str}` : "/admin/licitacoes";
  };
  const pill =
    "rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background";
  // Para os botões: o que já está no site (validado automaticamente ou corrigido) conta como publicado
  // (oferece tirar do ar ou arquivar); o que não passou nas verificações conta como aguardando revisão.
  const actionStatus = (s: EditorialStatus): EditorialStatus =>
    VISIBLE.includes(s) ? "PUBLISHED" : s === "ARCHIVED" ? "ARCHIVED" : "AWAITING_REVIEW";

  return (
    <div className="space-y-4">
      <h1 className="page-title">Licitações e contratos</h1>
      <p className="text-sm text-muted-foreground">
        Dados do PNCP e do LicitaCon aparecem no site quando passam nas verificações automáticas
        (“Validado”). Aqui você confirma, tira do ar para revisar ou arquiva. Toda mudança fica na
        auditoria.
      </p>
      <nav aria-label="Tipo" className="flex flex-wrap gap-2 text-sm">
        <Link
          href={href({ tipo: "licitacoes" })}
          aria-current={tab === "licitacoes" ? "page" : undefined}
          className={pill}
        >
          Licitações
        </Link>
        <Link
          href={href({ tipo: "contratos" })}
          aria-current={tab === "contratos" ? "page" : undefined}
          className={pill}
        >
          Contratos
        </Link>
        <Link
          href={href({ tipo: "precos" })}
          aria-current={tab === "precos" ? "page" : undefined}
          className={pill}
        >
          Preços acima da referência
        </Link>
      </nav>
      <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href({ status: f.value })}
            aria-current={filter === f.value ? "true" : undefined}
            className={pill}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <form method="get" className="flex flex-wrap gap-2" role="search">
        {tab !== "licitacoes" && <input type="hidden" name="tipo" value={tab} />}
        {filter && <input type="hidden" name="status" value={filter} />}
        <label htmlFor="q" className="sr-only">
          Buscar no objeto
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Buscar no objeto"
          className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm sm:max-w-xs"
        />
        <button
          type="submit"
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-muted"
        >
          Buscar
        </button>
      </form>

      {tab === "precos" ? (
        priceItems.length === 0 ? (
          <p className="text-muted-foreground">Nenhum item acima da referência.</p>
        ) : (
          <ul className="row-list">
            {priceItems.map((i) => (
              <li key={i.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{i.description}</span>
                  {i.priceReview === "DISMISSED" ? (
                    <span className="text-xs text-muted-foreground">Alerta oculto</span>
                  ) : (
                    <span className="text-xs font-semibold text-danger">
                      {i.pricePct !== null ? formatPct(Number(i.pricePct)) : ""} no site
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Pago {i.awardedUnit ? formatUnitPrice(Number(i.awardedUnit)) : "—"}
                  {i.unit ? `/${i.unit}` : ""} · mediana{" "}
                  {i.priceReference ? formatUnitPrice(Number(i.priceReference.median)) : "—"} (
                  {i.priceReference?.sampleCount ?? 0} compras, {i.priceReference?.agencyCount ?? 0}{" "}
                  órgãos) ·{" "}
                  <Link href={`/licitacoes/${i.procurement.id}#item-${i.id}`} className="underline">
                    {MODALITY_LABEL[i.procurement.modality] ?? "Licitação"}{" "}
                    {i.procurement.processNumber ?? ""}
                  </Link>
                </p>
                {i.priceReviewNote && <p className="text-xs">Nota: {i.priceReviewNote}</p>}
                {canPublish && (
                  <form action={setPriceReview} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={i.id} />
                    {i.priceReview === "DISMISSED" ? (
                      <>
                        <input type="hidden" name="review" value="RESTORED" />
                        <button
                          type="submit"
                          className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-muted"
                        >
                          Mostrar o alerta de novo
                        </button>
                      </>
                    ) : (
                      <>
                        <input type="hidden" name="review" value="DISMISSED" />
                        <label htmlFor={`nota-${i.id}`} className="sr-only">
                          Motivo para ocultar
                        </label>
                        <input
                          id={`nota-${i.id}`}
                          name="note"
                          required
                          maxLength={300}
                          placeholder="Por que a comparação não vale (aparece no site)"
                          className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm sm:max-w-md"
                        />
                        <button
                          type="submit"
                          className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-muted"
                        >
                          Ocultar alerta
                        </button>
                      </>
                    )}
                  </form>
                )}
              </li>
            ))}
          </ul>
        )
      ) : tab === "licitacoes" ? (
        procurements.length === 0 ? (
          <p className="text-muted-foreground">Nenhuma licitação com esses filtros.</p>
        ) : (
          <ul className="row-list">
            {procurements.map((p) => {
              const label =
                `${MODALITY_LABEL[p.modality] ?? p.modality} ${p.processNumber ?? ""}`.trim();
              return (
                <li key={p.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{label}</span>
                    <StatusBadge status={p.editorial} />
                    {p.origin === "DEMO" && (
                      <span className="text-xs font-semibold text-danger">DEMONSTRAÇÃO</span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm">{p.object}</p>
                  <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    {p.publishedAt && <span>Publicada em {formatDay(p.publishedAt)}</span>}
                    {p.estimatedValue && (
                      <span>Estimado {formatMoney(Number(p.estimatedValue))}</span>
                    )}
                    <SourceLink href={p.sourceUrl} />
                  </p>
                  {canPublish && (
                    <StatusActions
                      id={p.id}
                      status={actionStatus(p.editorial)}
                      action={setProcurementEditorial}
                      label={label}
                      extra={{ kind: "procurement" }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )
      ) : contracts.length === 0 ? (
        <p className="text-muted-foreground">Nenhum contrato com esses filtros.</p>
      ) : (
        <ul className="row-list">
          {contracts.map((c) => {
            const label = `Contrato ${c.number}`;
            return (
              <li key={c.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{label}</span>
                  <StatusBadge status={c.editorial} />
                  {c.origin === "DEMO" && (
                    <span className="text-xs font-semibold text-danger">DEMONSTRAÇÃO</span>
                  )}
                </div>
                <p className="line-clamp-2 text-sm">{c.object}</p>
                <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {c.signedAt && <span>Assinado em {formatDay(c.signedAt)}</span>}
                  <span>{formatMoney(Number(c.value))}</span>
                  <SourceLink href={c.sourceUrl} />
                </p>
                {canPublish && (
                  <StatusActions
                    id={c.id}
                    status={actionStatus(c.editorial)}
                    action={setProcurementEditorial}
                    label={label}
                    extra={{ kind: "contract" }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Mostrando até 50 itens, os mais recentes primeiro.
      </p>
    </div>
  );
}
