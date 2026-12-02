import { Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { SEARCH_SUGGESTIONS } from "@/lib/site";

/** Busca inteligente. Funciona sem JavaScript (GET /busca). A resposta por IA chega na Fase 6. */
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
          placeholder="O que você quer saber sobre Gravataí?"
          className="h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-28 text-base text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="submit"
          className="absolute right-2 top-1/2 inline-flex h-10 -translate-y-1/2 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-foreground hover:bg-accent-strong hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles className="size-4" aria-hidden="true" /> Buscar
        </button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sugestões de perguntas">
        {SEARCH_SUGGESTIONS.map((s) => (
          <li key={s}>
            <Link
              href={`/busca?q=${encodeURIComponent(s)}`}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-surface/80 px-3 text-sm text-muted-foreground transition-colors hover:border-accent hover:text-foreground"
            >
              {s}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
