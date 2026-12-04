import Link from "next/link";
import type { ReactNode } from "react";

const TABS = [
  { href: "/admin/resgate", label: "Visão geral" },
  { href: "/admin/resgate/apoiadores", label: "Apoiadores" },
  { href: "/admin/resgate/assinaturas", label: "Assinaturas" },
  { href: "/admin/resgate/depoimentos", label: "Depoimentos" },
  { href: "/admin/resgate/molduras", label: "Molduras" },
  { href: "/admin/resgate/projeto-de-lei", label: "Projeto de Lei" },
  { href: "/admin/resgate/linha-do-tempo", label: "Linha do tempo" },
  { href: "/admin/resgate/vereadores", label: "Vereadores" },
  { href: "/admin/resgate/compromissos", label: "Compromissos" },
  { href: "/admin/resgate/documentos", label: "Documentos" },
  { href: "/admin/resgate/indicadores", label: "Indicadores" },
  { href: "/admin/resgate/sugestoes", label: "Sugestões" },
  { href: "/admin/resgate/novidades", label: "Novidades" },
  { href: "/admin/resgate/relatorios", label: "Relatórios" },
  { href: "/admin/resgate/configuracoes", label: "Configurações" },
] as const;
export type RescueTab = (typeof TABS)[number]["href"];

/** Cabeçalho + abas da área Resgate Voluntário no painel. */
export function RescueAdminHeader({
  current,
  description,
}: {
  current: RescueTab;
  description?: ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h1 className="page-title">Resgate Voluntário</h1>
        {description && <p className="max-w-3xl text-muted-foreground">{description}</p>}
      </div>
      <nav
        aria-label="Resgate Voluntário"
        className="flex flex-wrap gap-1 rounded-[1.5rem] bg-muted p-1 text-sm"
      >
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current === t.href ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full px-4 font-medium ${current === t.href ? "bg-surface shadow-[var(--shadow-soft)]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export const field =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const area =
  "w-full rounded-xl border border-border bg-surface p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const dateInput = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
