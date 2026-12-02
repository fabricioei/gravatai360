import { prisma } from "@g360/database";
import { Badge, Button } from "@g360/ui";
import { ROLE_LABELS, ROLES, canGrantRole, formatDate, hasPermission, isRole } from "@g360/shared";
import { requirePermission } from "@/lib/authz";
import { grantRole, revokeRole } from "../actions";

export const metadata = { title: "Usuários e papéis" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const viewer = await requirePermission("users.read", "/admin/usuarios");
  const { q } = await searchParams;
  const query = (q ?? "").trim().slice(0, 100);
  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      ...(query
        ? {
            OR: [
              { email: { contains: query, mode: "insensitive" } },
              { name: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { roles: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const canManage = hasPermission(viewer.roles, "roles.manage");
  const grantable = canManage ? ROLES.filter((r) => canGrantRole(viewer.roles, r)) : [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Usuários e papéis</h1>
      <form method="get" className="flex max-w-md gap-2" role="search">
        <label htmlFor="q" className="sr-only">
          Buscar usuário
        </label>
        <input
          id="q"
          name="q"
          defaultValue={query}
          placeholder="Nome ou e-mail"
          className="h-11 flex-1 rounded-xl border border-border bg-surface px-3 text-sm"
        />
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>
      <div
        className="overflow-x-auto rounded-2xl border border-border bg-surface"
        role="region"
        aria-label="Tabela com rolagem horizontal"
        tabIndex={0}
      >
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Usuário
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                MFA
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Papéis
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Conceder papel
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border align-top last:border-0">
                <th scope="row" className="px-4 py-3 font-medium">
                  {u.name}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {u.email} · desde {formatDate(u.createdAt, { dateStyle: "short" })}
                  </span>
                </th>
                <td className="px-4 py-3">
                  {u.twoFactorEnabled ? <Badge tone="success">Ativo</Badge> : <Badge>—</Badge>}
                </td>
                <td className="px-4 py-3">
                  <ul className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <li key={r.roleKey}>
                        <form action={revokeRole} className="inline-flex">
                          <input type="hidden" name="userId" value={u.id} />
                          <input type="hidden" name="role" value={r.roleKey} />
                          <Badge tone="accent">
                            {isRole(r.roleKey) ? ROLE_LABELS[r.roleKey] : r.roleKey}
                            {canManage && canGrantRole(viewer.roles, r.roleKey) && (
                              <button
                                type="submit"
                                className="ml-1 rounded px-1 hover:bg-danger/20"
                                aria-label={`Remover papel ${ROLE_LABELS[r.roleKey]} de ${u.name}`}
                              >
                                ×
                              </button>
                            )}
                          </Badge>
                        </form>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-4 py-3">
                  {grantable.length > 0 && (
                    <form action={grantRole} className="flex flex-wrap gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <label className="sr-only" htmlFor={`role-${u.id}`}>
                        Papel
                      </label>
                      <select
                        id={`role-${u.id}`}
                        name="role"
                        className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
                      >
                        {grantable.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" type="submit" variant="outline">
                        Conceder
                      </Button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Toda concessão ou remoção de papel é registrada na auditoria. Papéis administrativos exigem
        MFA para acessar o painel.
      </p>
    </div>
  );
}
