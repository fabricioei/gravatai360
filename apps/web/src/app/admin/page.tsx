import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { prisma } from "@g360/database";
import { adminPending } from "@/lib/admin-pending";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Visão geral" };

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

function since24h() {
  return new Date(Date.now() - 86_400_000);
}

export default async function AdminHome() {
  const viewer = await requirePermission("admin.access", "/admin");
  const dayAgo = since24h();
  const [p, users, sources, healthy, jobs, security] = await Promise.all([
    adminPending(),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.publicSource.count(),
    prisma.publicSource.count({ where: { health: "HEALTHY" } }),
    prisma.collectionJob.count({ where: { enabled: true } }),
    prisma.securityEvent.count({ where: { createdAt: { gte: dayAgo } } }),
  ]);

  const tasks = [
    {
      href: "/admin/resumos",
      n: p.summaries,
      title: plural(p.summaries, "resumo para revisar", "resumos para revisar"),
      hint: "Textos simples e “o que muda para você” escritos pela IA.",
    },
    {
      href: "/admin/openbot",
      n: p.openbot,
      title: plural(p.openbot, "nota do OpenBot", "notas do OpenBot"),
      hint: "Notas e sugestões de atualização aguardando conferência.",
    },
    {
      href: "/admin/projetos",
      n: p.projects,
      title: plural(p.projects, "projeto de lei", "projetos de lei"),
      hint: "Matérias importadas aguardando revisão antes de publicar.",
    },
    {
      href: "/admin/representantes",
      n: p.reps,
      title: plural(p.reps, "perfil de representante", "perfis de representantes"),
      hint: "Vereadores e prefeito com dados novos para conferir.",
    },
    {
      href: "/admin/leis",
      n: p.laws,
      title: plural(p.laws, "lei ou decreto", "leis e decretos"),
      hint: "Atos importados aguardando revisão.",
    },
    {
      href: "/admin/moderacao",
      n: p.moderation,
      title: plural(p.moderation, "item na moderação", "itens na moderação"),
      hint: "Comentários, ideias e perguntas de moradores.",
    },
    {
      href: "/admin/correcoes",
      n: p.corrections,
      title: plural(p.corrections, "pedido de correção", "pedidos de correção"),
      hint: "Alguém apontou um erro no portal.",
    },
    {
      href: "/admin/agentes",
      n: p.runsFailed,
      title: plural(p.runsFailed, "coleta com falha", "coletas com falha"),
      hint: "Tarefas de coleta cuja última execução (24 horas) falhou.",
    },
  ];
  const open = tasks.filter((t) => t.n > 0);
  const done = tasks.filter((t) => t.n === 0);
  const total = open.reduce((s, t) => s + t.n, 0);
  const firstName = viewer.user.name.trim().split(/\s+/)[0];

  return (
    <div className="space-y-12">
      <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#eef3f7] p-6 sm:rounded-[2rem] sm:p-10 dark:bg-muted">
        <div className="mesh -z-10 opacity-70" aria-hidden="true" />
        <p className="pill bg-surface/80">Olá, {firstName}</p>
        <h1 data-reveal className="display-2 mt-4">
          Visão geral
        </h1>
        <p className="mt-3 max-w-xl text-pretty text-lg text-muted-foreground">
          {total > 0
            ? `${total} ${plural(total, "item espera", "itens esperam")} por alguém da equipe. Nada vai ao site sem revisão.`
            : "Nenhuma pendência de revisão agora. Tudo o que entrou já foi conferido."}
        </p>
      </header>

      <section aria-labelledby="pendencias" className="space-y-5">
        <div>
          <p className="pill">Precisa de você</p>
          <h2 id="pendencias" className="section-title mt-3">
            Pendências
          </h2>
        </div>
        {open.length > 0 && (
          <ul data-stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {open.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className="group flex h-full flex-col rounded-[1.5rem] bg-surface p-5 shadow-soft ring-1 ring-border transition-transform duration-300 ease-[var(--ease-out)] hover:-translate-y-0.5"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="figure text-5xl text-danger">{t.n}</span>
                    <ArrowUpRight
                      className="size-5 text-muted-foreground transition-colors group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-3 font-semibold">{t.title}</span>
                  <span className="mt-1 text-sm text-muted-foreground">{t.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <div className="panel p-4 sm:p-5">
            <p className="px-1 text-sm text-muted-foreground">Em dia</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {done.map((t) => (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-surface px-3.5 text-sm shadow-soft hover:text-accent-strong"
                  >
                    <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                    {t.href === "/admin/agentes" ? "Coletas sem falha" : capitalize(t.title)}: 0
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="saude" className="space-y-5">
        <div>
          <p className="pill">Sistema</p>
          <h2 id="saude" className="section-title mt-3">
            Saúde do portal
          </h2>
        </div>
        <dl className="stat-row">
          <div>
            <dt className="text-sm text-muted-foreground">Fontes operando</dt>
            <dd className="stat-value">
              {healthy}
              <span className="text-lg text-muted-foreground"> de {sources}</span>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Agentes habilitados</dt>
            <dd className="stat-value">{jobs}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Eventos de segurança (24h)</dt>
            <dd className="stat-value">{security}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Usuários ativos</dt>
            <dd className="stat-value">{users}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2 text-sm">
          {[
            ["/admin/fontes", "Fontes e integrações"],
            ["/admin/agentes", "Agentes e filas"],
            ["/admin/seguranca", "Segurança"],
            ["/admin/lancamento", "Pronto para lançar?"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href!}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-4 font-medium hover:bg-muted"
            >
              {label}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
