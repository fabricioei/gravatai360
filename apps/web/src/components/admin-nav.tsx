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
                "block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted",
                active ? "bg-muted text-foreground" : "text-muted-foreground",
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
