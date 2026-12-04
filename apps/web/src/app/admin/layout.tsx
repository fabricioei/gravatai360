import type { Metadata } from "next";
import { AdminNav, type AdminNavGroup } from "@/components/admin-nav";
import { adminPending, type AdminPending } from "@/lib/admin-pending";
import { requirePermission } from "@/lib/authz";

export const metadata: Metadata = {
  title: { default: "Painel", template: "%s · Painel Gravataí360" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function groups(p: AdminPending | null): AdminNavGroup[] {
  return [
    {
      label: "Painel",
      items: [
        { href: "/admin", label: "Visão geral", ready: true },
        { href: "/admin/lancamento", label: "Pronto para lançar?", ready: true },
      ],
    },
    {
      label: "Revisão de conteúdo",
      items: [
        { href: "/admin/resumos", label: "Resumos simples", ready: true, pending: p?.summaries },
        { href: "/admin/openbot", label: "OpenBot", ready: true, pending: p?.openbot },
        { href: "/admin/projetos", label: "Projetos", ready: true, pending: p?.projects },
        { href: "/admin/representantes", label: "Representantes", ready: true, pending: p?.reps },
        { href: "/admin/leis", label: "Leis e decretos", ready: true, pending: p?.laws },
        { href: "/admin/importacao", label: "Importação manual", ready: true },
        { href: "/admin/documentos", label: "Documentos", ready: true },
        { href: "/admin/impostos", label: "Regras de impostos", ready: true },
        { href: "/admin/licitacoes", label: "Licitações e contratos", ready: true },
      ],
    },
    {
      label: "Participação",
      items: [
        { href: "/admin/moderacao", label: "Moderação", ready: true, pending: p?.moderation },
        { href: "/admin/meu-bairro", label: "Meu Bairro", ready: true },
        {
          href: "/admin/resgate",
          label: "Resgate Voluntário",
          ready: true,
          pending: p?.rescue,
        },
        { href: "/admin/correcoes", label: "Correções", ready: true, pending: p?.corrections },
        { href: "/admin/consultas", label: "Consultas públicas", ready: true },
        { href: "/admin/notificacoes", label: "Notificações", ready: true },
      ],
    },
    {
      label: "Dados e coletas",
      items: [
        { href: "/admin/fontes", label: "Fontes e integrações", ready: true },
        { href: "/admin/agentes", label: "Agentes e filas", ready: true, pending: p?.runsFailed },
        { href: "/admin/ia", label: "Uso da IA", ready: true },
        { href: "/admin/backup", label: "Backup", ready: true },
      ],
    },
    {
      label: "Pessoas e segurança",
      items: [
        { href: "/admin/usuarios", label: "Usuários e papéis", ready: true },
        { href: "/admin/seguranca", label: "Segurança", ready: true },
        { href: "/admin/auditoria", label: "Auditoria", ready: true },
        { href: "/admin/configuracoes", label: "Configurações", ready: true },
      ],
    },
  ];
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requirePermission("admin.access", "/admin");
  const pending = await adminPending().catch(() => null);
  const initial = viewer.user.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="admin-area container-page grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 py-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:py-10">
      <aside
        aria-label="Menu do painel"
        className="lg:self-start lg:rounded-[1.75rem] lg:bg-muted lg:p-3"
      >
        <div className="mb-4 flex items-center gap-3 px-1 lg:mb-5 lg:px-2 lg:pt-2">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-sm font-semibold text-background"
            aria-hidden="true"
          >
            {initial}
          </span>
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">Painel</span>
            <span className="block truncate text-sm font-medium">{viewer.user.name}</span>
          </span>
        </div>
        <AdminNav groups={groups(pending)} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
