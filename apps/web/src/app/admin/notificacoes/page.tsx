import { prisma } from "@g360/database";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Notificações" };

const TARGET: Record<string, string> = {
  REPRESENTATIVE: "Representantes",
  BILL: "Projetos de lei",
  TAX: "Impostos",
  PROCUREMENT: "Licitações",
  PUBLIC_WORK: "Obras",
  NEIGHBORHOOD: "Bairros",
  IDEA: "Ideias",
  QUESTION: "Perguntas",
};
const int = new Intl.NumberFormat("pt-BR");
const since = (days: number) => new Date(Date.now() - days * 86400_000);

/** Visão agregada dos avisos. Não mostra quem recebeu nem quem segue o quê. */
export default async function AdminNotificationsPage() {
  await requirePermission("settings.manage", "/admin/notificacoes");
  const [d7, d30, unread, read30, follows, off, recent] = await Promise.all([
    prisma.notification.count({ where: { channel: "IN_APP", createdAt: { gte: since(7) } } }),
    prisma.notification.count({ where: { channel: "IN_APP", createdAt: { gte: since(30) } } }),
    prisma.notification.count({ where: { channel: "IN_APP", readAt: null } }),
    prisma.notification.count({
      where: { channel: "IN_APP", createdAt: { gte: since(30) }, readAt: { not: null } },
    }),
    prisma.follow.groupBy({ by: ["targetType"], _count: { _all: true } }),
    prisma.follow.count({ where: { frequency: "OFF" } }),
    prisma.notification.groupBy({
      by: ["title", "url"],
      where: { channel: "IN_APP", createdAt: { gte: since(30) } },
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: "desc" } },
      take: 15,
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Notificações</h1>

      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-4">
        {[
          ["Avisos nos últimos 7 dias", d7],
          ["Avisos nos últimos 30 dias", d30],
          ["Lidos (30 dias)", read30],
          ["Ainda não lidos (total)", unread],
        ].map(([label, n]) => (
          <div key={label as string} className="border-b border-r border-border p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{int.format(n as number)}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="canais" className="space-y-2">
        <h2 id="canais" className="text-lg font-semibold">
          Canais
        </h2>
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
          <li className="flex flex-wrap justify-between gap-2 p-3">
            <span>No site (sino do perfil)</span>
            <span className="font-medium text-success">Ligado</span>
          </li>
          {["E-mail", "Notificação no navegador", "WhatsApp"].map((c) => (
            <li key={c} className="flex flex-wrap justify-between gap-2 p-3">
              <span>{c}</span>
              <span className="text-muted-foreground">
                Não ligado: depende de credenciais e da sua autorização
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="seguindo" className="space-y-2">
        <h2 id="seguindo" className="text-lg font-semibold">
          O que as pessoas acompanham
        </h2>
        {follows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ninguém acompanha nada ainda.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
            {follows
              .sort((a, b) => b._count._all - a._count._all)
              .map((f) => (
                <li key={f.targetType} className="flex justify-between gap-2 p-3">
                  <span>{TARGET[f.targetType] ?? f.targetType}</span>
                  <span className="tabular-nums">{int.format(f._count._all)}</span>
                </li>
              ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          {int.format(off)} {off === 1 ? "acompanhamento está" : "acompanhamentos estão"} com avisos
          desligados pela própria pessoa.
        </p>
      </section>

      <section aria-labelledby="recentes" className="space-y-2">
        <h2 id="recentes" className="text-lg font-semibold">
          Avisos enviados nos últimos 30 dias
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum aviso no período.</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface text-sm">
            {recent.map((r) => (
              <li key={`${r.title}|${r.url}`} className="space-y-1 p-3">
                <p className="font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground">
                  {int.format(r._count._all)} {r._count._all === 1 ? "pessoa" : "pessoas"}
                  {r._max.createdAt ? ` · último em ${formatDateTime(r._max.createdAt)}` : ""}
                  {r.url ? ` · ${r.url}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
