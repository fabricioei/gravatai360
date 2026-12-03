"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@g360/ui";

export interface AdminNavItem {
  href: string;
  label: string;
  ready: boolean;
  /** Pendências que pedem ação (aparece como número ao lado do item). */
  pending?: number;
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

/**
 * Menu do painel. No computador: lista lateral agrupada por assunto, com o número de pendências de cada área.
 * No celular: os mesmos itens em pílulas roláveis na horizontal.
 */
export function AdminNav({ groups }: { groups: AdminNavGroup[] }) {
  const pathname = usePathname();
  const all = groups.flatMap((g) => g.items).filter((i) => i.ready);
  return (
    <>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:hidden">
        {all.map((i) => {
          const active = isActive(pathname, i.href);
          return (
            <li key={i.href} className="shrink-0">
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {i.label}
                {!!i.pending && (
                  <span className="rounded-full bg-danger px-1.5 text-xs leading-5 text-white">
                    {i.pending}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="hidden space-y-5 lg:block">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items
                .filter((i) => i.ready)
                .map((i) => {
                  const active = isActive(pathname, i.href);
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-sm transition-colors",
                          active
                            ? "bg-surface font-medium text-foreground shadow-soft"
                            : "text-muted-foreground hover:bg-surface/70 hover:text-foreground",
                        )}
                      >
                        <span>{i.label}</span>
                        {!!i.pending && (
                          <span
                            className="min-w-6 rounded-full bg-danger px-1.5 text-center text-xs leading-5 text-white"
                            aria-label={`${i.pending} pendente${i.pending > 1 ? "s" : ""}`}
                          >
                            {i.pending}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
