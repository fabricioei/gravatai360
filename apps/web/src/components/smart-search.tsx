import { Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { SEARCH_SUGGESTIONS } from "@/lib/site";

/** Busca nos dados publicados. Funciona sem JavaScript (GET /busca). */
export function SmartSearch({
  autoFocus = false,
  defaultValue = "",
}: {
  autoFocus?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className="w-full">
      <form action="/busca" method="get" role="search" className="relative">
        <label htmlFor="busca-inteligente" className="sr-only">
          O que você quer saber sobre Gravataí?
        </label>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          id="busca-inteligente"
          name="q"
          type="search"
          minLength={2}
          maxLength={200}
          required
          defaultValue={defaultValue}
          autoFocus={autoFocus}
          placeholder="O que você quer saber?"
          className="h-14 w-full rounded-xl border border-border bg-surface pl-12 pr-16 text-base sm:pr-32 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          className="absolute right-2 top-1/2 inline-flex h-10 -translate-y-1/2 items-center gap-1.5 rounded-lg bg-accent px-3 sm:px-4 text-sm font-semibold text-accent-foreground hover:bg-accent-strong hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Buscar</span>
        </button>
      </form>
      <ul
        className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        aria-label="Sugestões de perguntas"
      >
        {SEARCH_SUGGESTIONS.map((s) => (
          <li key={s} className="shrink-0">
            <Link
              href={`/busca?q=${encodeURIComponent(s)}`}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-surface/80 px-3.5 text-[0.8125rem] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              {s}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
