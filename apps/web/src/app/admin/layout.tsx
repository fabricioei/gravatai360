import type { Metadata } from "next";
import { AdminNav, type AdminNavItem } from "@/components/admin-nav";
import { requirePermission } from "@/lib/authz";

export const metadata: Metadata = {
  title: { default: "Painel", template: "%s · Painel Gravataí360" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const ITEMS: AdminNavItem[] = [
  { href: "/admin", label: "Visão geral", ready: true },
  { href: "/admin/fontes", label: "Fontes e integrações", ready: true },
  { href: "/admin/agentes", label: "Agentes e filas", ready: true },
  { href: "/admin/usuarios", label: "Usuários e papéis", ready: true },
  { href: "/admin/correcoes", label: "Correções", ready: true },
  { href: "/admin/auditoria", label: "Auditoria", ready: true },
  { href: "/admin/seguranca", label: "Segurança", ready: true },
  { href: "/admin/representantes", label: "Representantes", ready: true },
  { href: "/admin/projetos", label: "Projetos", ready: true },
  { href: "/admin/leis", label: "Leis e decretos", ready: true },
  { href: "/admin/importacao", label: "Importação manual", ready: true },
  { href: "/admin/resumos", label: "Resumos simples", ready: true },
  { href: "/admin/openbot", label: "OpenBot", ready: true },
  { href: "/admin/ia", label: "Uso da IA", ready: true },
  { href: "/admin/impostos", label: "Regras de impostos", ready: true },
  { href: "/admin/documentos", label: "Documentos", ready: true },
  { href: "/admin/moderacao", label: "Moderação", ready: true },
  { href: "/admin/consultas", label: "Consultas públicas", ready: true },
  { href: "/admin/licitacoes", label: "Licitações e contratos", ready: true },
  { href: "/admin/notificacoes", label: "Notificações", ready: true },
  { href: "/admin/configuracoes", label: "Configurações", ready: true },
  { href: "/admin/backup", label: "Backup", ready: true },
  { href: "/admin/lancamento", label: "Pronto para lançar?", ready: true },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requirePermission("admin.access", "/admin");
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 py-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-12">
      <aside aria-label="Menu do painel" className="lg:sticky lg:top-20 lg:self-start">
        <p className="label-mono mb-3 px-3 text-muted-foreground">Painel · {viewer.user.name}</p>
        <AdminNav items={ITEMS} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
