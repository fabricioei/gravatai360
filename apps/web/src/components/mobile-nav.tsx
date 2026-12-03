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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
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
                  "press relative flex min-h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground transition-colors",
                  "before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:origin-center before:scale-x-0 before:rounded-full before:bg-accent before:transition-transform before:duration-300 before:ease-[var(--ease-out)]",
                  active && "text-foreground before:scale-x-100",
                )}
              >
                <Icon className="size-[1.35rem]" strokeWidth={1.75} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
