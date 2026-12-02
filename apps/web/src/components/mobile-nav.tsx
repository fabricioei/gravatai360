"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@g360/ui";
import { MOBILE_NAV } from "@/lib/site";

/** Menu inferior fixo no celular: alvos de toque ≥ 48px, rótulos sempre visíveis. */
export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navegação principal (celular)"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground",
                  active && "text-accent-strong",
                )}
              >
                <Icon className="size-6" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
