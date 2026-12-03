import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

export interface IndexItem {
  href: string;
  title: string;
  text: string;
  /** Selo opcional ao lado do título (ex.: situação da seção). */
  badge?: ReactNode;
}

/** Índice numerado em linhas com fio fino: o padrão do portal para listas de seções. */
export function IndexList({ items, className = "" }: { items: IndexItem[]; className?: string }) {
  return (
    <ul className={`grid border-t border-foreground/15 sm:grid-cols-2 sm:gap-x-10 ${className}`}>
      {items.map((s, i) => (
        <li key={s.href} className="border-b border-border">
          <Link
            href={s.href}
            className="group flex min-h-16 items-baseline gap-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:py-6"
          >
            <span className="label-mono w-6 shrink-0 text-muted-foreground" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0 flex-1 transition-transform duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1.5">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-xl font-medium tracking-[-0.02em] sm:text-2xl">
                  {s.title}
                </span>
                {s.badge}
              </span>
              <span className="mt-1 block max-w-md text-pretty text-sm leading-snug text-muted-foreground">
                {s.text}
              </span>
            </span>
            <ArrowUpRight
              className="size-5 shrink-0 self-center text-muted-foreground transition-[transform,color] duration-300 ease-[var(--ease-out)] group-hover:text-accent-strong [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
