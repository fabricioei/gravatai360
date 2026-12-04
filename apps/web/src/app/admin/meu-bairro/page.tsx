import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@g360/database";
import { Badge, Button, Input, Label } from "@g360/ui";
import { REPORT_STATUS, REPORT_STATUS_TONE, formatDate } from "@g360/shared";
import { Pager } from "@/components/procurement";
import { requirePermission } from "@/lib/authz";
import {
  adminReportQuery,
  adminReportWhere,
  listAdminReports,
  parseAdminReportFilters,
} from "@/lib/admin-reports";
import { listCategories, listNeighborhoods } from "@/lib/reports";
import { MeuBairroTabs } from "./tabs";

export const metadata = { title: "Meu Bairro" };
export const dynamic = "force-dynamic";

const PAGE = 30;
const select = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm";

export default async function AdminReports({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission("moderation.review", "/admin/meu-bairro");
  const sp = await searchParams;
  const f = parseAdminReportFilters(sp);
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const [rows, total, categories, neighborhoods, byStatus] = await Promise.all([
    listAdminReports(f, { skip: (page - 1) * PAGE, take: PAGE }),
    prisma.citizenReport.count({ where: adminReportWhere(f) }),
    listCategories(),
    listNeighborhoods(),
    prisma.citizenReport.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const count = Object.fromEntries(byStatus.map((s) => [s.status, s._count._all]));
  const query = adminReportQuery(f);
  const href = (p: number) => {
    const u = new URLSearchParams(query);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/admin/meu-bairro?${s}` : "/admin/meu-bairro";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Meu Bairro</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ocorrências, fotos, duplicadas e correções. Novos registros passam antes pela{" "}
            <Link href="/admin/moderacao" className="underline underline-offset-2">
              Moderação
            </Link>
            .
          </p>
        </div>
        <a
          href={`/admin/meu-bairro/exportar${query ? `?${query}` : ""}`}
          className="press inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
        >
          <Download className="size-4" aria-hidden="true" />
          Exportar CSV
        </a>
      </div>
      <MeuBairroTabs current="/admin/meu-bairro" />

      <ul className="flex flex-wrap gap-2 text-xs" aria-label="Total por situação">
        {(Object.keys(REPORT_STATUS) as (keyof typeof REPORT_STATUS)[]).map((k) =>
          count[k] ? (
            <li key={k}>
              <Link
                href={`/admin/meu-bairro?situacao=${k}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 hover:bg-muted"
              >
                {REPORT_STATUS[k]} <strong>{count[k]}</strong>
              </Link>
            </li>
          ) : null,
        )}
      </ul>

      <form
        method="get"
        className="grid gap-3 rounded-3xl bg-muted p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="grid gap-1 lg:col-span-2">
          <Label htmlFor="f-q">Protocolo, título ou rua</Label>
          <Input id="f-q" name="q" defaultValue={f.q} maxLength={80} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="f-st">Situação</Label>
          <select id="f-st" name="situacao" defaultValue={f.status ?? ""} className={select}>
            <option value="">Todas</option>
            {Object.entries(REPORT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="f-cat">Categoria</Label>
          <select id="f-cat" name="categoria" defaultValue={f.category ?? ""} className={select}>
            <option value="">Todas</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="f-nb">Bairro</Label>
          <select id="f-nb" name="bairro" defaultValue={f.neighborhood ?? ""} className={select}>
            <option value="">Todos</option>
            {neighborhoods.map((n) => (
              <option key={n.slug} value={n.slug}>
                {n.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 lg:col-span-5">
          <Button type="submit" size="sm">
            Filtrar
          </Button>
          {query && (
            <Link href="/admin/meu-bairro" className="text-sm underline underline-offset-2">
              Limpar
            </Link>
          )}
        </div>
      </form>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total.toLocaleString("pt-BR")} {total === 1 ? "ocorrência" : "ocorrências"}
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma ocorrência com estes filtros.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge tone={REPORT_STATUS_TONE[r.status]}>{REPORT_STATUS[r.status]}</Badge>
                  <code>{r.protocol ?? r.id}</code>
                  <span>{r.categoryRef?.name}</span>
                  {r.neighborhood && <span>{r.neighborhood.name}</span>}
                  <time dateTime={r.createdAt.toISOString()}>{formatDate(r.createdAt)}</time>
                </div>
                <p className="font-medium [overflow-wrap:anywhere]">{r.title ?? "(sem título)"}</p>
                <p className="text-xs text-muted-foreground">
                  {r._count.supports} apoios · {r._count.media} fotos
                  {r.reopenCount > 0 ? ` · reaberta ${r.reopenCount}x` : ""}
                </p>
              </div>
              <Link
                href={`/admin/meu-bairro/${r.protocol ?? r.id}`}
                className="press inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium hover:bg-muted"
              >
                Gerenciar<span className="sr-only"> {r.protocol ?? r.id}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        pages={Math.max(1, Math.ceil(total / PAGE))}
        href={href}
        noun="ocorrências"
      />
    </div>
  );
}
