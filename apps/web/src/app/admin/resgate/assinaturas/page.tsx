import { prisma } from "@g360/database";
import { Button } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { deleteSignature, fixSignatureNeighborhood } from "../../resgate-actions";
import { RescueAdminHeader, field } from "../ui";

export const metadata = { title: "Assinaturas · Resgate Voluntário" };
export const dynamic = "force-dynamic";

const PAGE = 100;

export default async function Signatures({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; situacao?: string; p?: string }>;
}) {
  await requirePermission("moderation.review", "/admin/resgate/assinaturas");
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 80) ?? "";
  const page = Math.max(1, Number(sp.p) || 1);
  const where = {
    ...(sp.situacao === "pendentes"
      ? { confirmedAt: null }
      : sp.situacao === "todas"
        ? {}
        : { confirmedAt: { not: null } }),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { neighborhood: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.rescueSignature.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true,
        name: true,
        neighborhood: true,
        publishName: true,
        confirmedAt: true,
        createdAt: true,
      },
    }),
    prisma.rescueSignature.count({ where }),
  ]);
  return (
    <div className="space-y-8">
      <RescueAdminHeader
        current="/admin/resgate/assinaturas"
        description="E-mails não aparecem aqui: depois da confirmação eles são apagados. Assinaturas pendentes vencem em 48 horas sem contar no site."
      />
      <form className="flex flex-wrap items-end gap-3" role="search">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Buscar nome ou bairro</span>
          <input name="q" defaultValue={q} className={field} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Situação</span>
          <select name="situacao" defaultValue={sp.situacao ?? ""} className={field}>
            <option value="">Confirmadas</option>
            <option value="pendentes">Aguardando confirmação</option>
            <option value="todas">Todas</option>
          </select>
        </label>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        <a
          href="/admin/resgate/assinaturas/exportar"
          className="ml-auto inline-flex h-11 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background"
        >
          Exportar relatório (CSV)
        </a>
      </form>
      <p className="text-sm text-muted-foreground">
        {total} assinatura(s){total > PAGE && ` · página ${page}`}
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {rows.map((r) => (
          <li key={r.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <p className="font-medium">
                {r.name}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  ·{" "}
                  {r.confirmedAt
                    ? `confirmada ${formatDateTime(r.confirmedAt)}`
                    : `pendente desde ${formatDateTime(r.createdAt)}`}
                  {r.publishName ? " · nome público autorizado" : ""}
                </span>
              </p>
              <form action={fixSignatureNeighborhood} className="mt-2 flex flex-wrap gap-2">
                <input type="hidden" name="id" value={r.id} />
                <label className="sr-only" htmlFor={`b-${r.id}`}>
                  Bairro
                </label>
                <input
                  id={`b-${r.id}`}
                  name="neighborhood"
                  defaultValue={r.neighborhood}
                  className={`${field} h-9 max-w-xs`}
                />
                <Button type="submit" size="sm" variant="outline">
                  Corrigir bairro
                </Button>
              </form>
            </div>
            <form action={deleteSignature} className="flex flex-wrap items-start gap-2">
              <input type="hidden" name="id" value={r.id} />
              <label className="sr-only" htmlFor={`m-${r.id}`}>
                Motivo da remoção
              </label>
              <input
                id={`m-${r.id}`}
                name="reason"
                required
                minLength={5}
                placeholder="Motivo (pedido do titular, fraude…)"
                className={`${field} h-9 w-64`}
              />
              <Button type="submit" size="sm" variant="danger">
                Remover
              </Button>
            </form>
          </li>
        ))}
      </ul>
      {total > page * PAGE && (
        <a
          className="underline"
          href={`?${new URLSearchParams({ ...(q ? { q } : {}), ...(sp.situacao ? { situacao: sp.situacao } : {}), p: String(page + 1) })}`}
        >
          Próxima página
        </a>
      )}
    </div>
  );
}
