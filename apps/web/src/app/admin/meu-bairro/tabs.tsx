import Link from "next/link";

const TABS = [
  { href: "/admin/meu-bairro", label: "Ocorrências" },
  { href: "/admin/meu-bairro/categorias", label: "Categorias" },
  { href: "/admin/meu-bairro/orgaos", label: "Quem resolve" },
  { href: "/admin/meu-bairro/bairros", label: "Bairros" },
] as const;

/** Abas da área Meu Bairro no painel. */
export function MeuBairroTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Meu Bairro" className="flex flex-wrap gap-1 rounded-full bg-muted p-1 text-sm">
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
  );
}
