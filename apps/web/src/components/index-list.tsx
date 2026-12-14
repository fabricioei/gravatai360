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

/** Índice numerado com fios finos (sem cartões): o padrão do portal para listas de seções. */
export function IndexList({
  items,
  className = "",
  plain = false,
}: {
  items: IndexItem[];
  className?: string;
  /** Sem numeração nem setas: para listas que não são uma sequência (ex.: atalhos da inicial). */
  plain?: boolean;
}) {
  return (
    <ul
      className={`grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-16 ${className}`}
    >
      {items.map((s, i) => (
        <li key={s.href} className="border-b border-border">
          <Link
            href={s.href}
            className="group flex h-full min-h-16 items-baseline gap-4 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {!plain && (
              <span className="label-mono w-6 shrink-0 text-muted-foreground" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  className={`text-xl font-medium tracking-[-0.02em] sm:text-2xl ${plain ? "underline-offset-4 group-hover:underline" : ""}`}
                >
                  {s.title}
                </span>
                {s.badge}
              </span>
              <span className="mt-1 block max-w-md text-pretty text-sm leading-snug text-muted-foreground">
                {s.text}
              </span>
            </span>
            {!plain && (
              <ArrowUpRight
                className="size-5 shrink-0 self-center text-muted-foreground transition-[transform,color] duration-300 ease-[var(--ease-out)] group-hover:text-accent-strong [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
