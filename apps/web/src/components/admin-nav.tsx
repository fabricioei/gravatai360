"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@g360/ui";

export interface AdminNavItem {
  href: string;
  label: string;
  ready: boolean;
}

export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((i) => {
        const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
        if (!i.ready) {
          return (
            <li key={i.href}>
              <span
                className="flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted-foreground/70"
                aria-disabled="true"
              >
                {i.label} <span className="text-[10px] uppercase tracking-wide">em breve</span>
              </span>
            </li>
          );
        }
        return (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "block whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors hover:text-foreground lg:border-b-0 lg:border-l-2 lg:py-1.5",
                active
                  ? "border-accent-strong font-medium text-foreground"
                  : "border-transparent text-muted-foreground",
              )}
            >
              {i.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
