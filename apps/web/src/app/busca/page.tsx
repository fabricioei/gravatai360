import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Badge } from "@g360/ui";
import { formatDate } from "@g360/shared";
import { prisma } from "@g360/database";
import { SEARCH_KINDS, siteSearch } from "@g360/database/search";
import { PageHeader } from "@/components/page-header";
import { SmartSearch } from "@/components/smart-search";
import { getMunicipality } from "@/lib/data";
import { graviEnabled } from "@/lib/gravi";

export const metadata: Metadata = { title: "Busca" };
export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().slice(0, 200);
  const m = query.length >= 2 ? await getMunicipality().catch(() => null) : null;
  const hits = m
    ? await siteSearch(prisma, m.id, query, {
        limit: 40,
        hideDemo: process.env.NODE_ENV === "production",
      }).catch(() => [])
    : [];
  return (
    <>
      <PageHeader eyebrow="Busca" title="O que você quer saber sobre Gravataí?">
        <div className="mt-6 max-w-2xl">
          <SmartSearch defaultValue={query} autoFocus={!query} />
        </div>
      </PageHeader>
      <div className="container-page space-y-4 py-8">
        {query && (
          <>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {hits.length === 0
                ? `Nada encontrado para “${query}” nos dados publicados.`
                : `${hits.length} ${hits.length === 1 ? "resultado" : "resultados"} para “${query}”`}
            </p>
            {graviEnabled() && (
              <Link
                href={`/ia?q=${encodeURIComponent(query)}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium underline"
              >
                <Sparkles className="size-4" aria-hidden="true" /> Perguntar ao Gravi
              </Link>
            )}
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
              {hits.map((h) => (
                <li key={`${h.kind}:${h.id}`} className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{SEARCH_KINDS[h.kind]}</Badge>
                    {h.url.startsWith("/") ? (
                      <Link href={h.url} className="font-medium underline-offset-2 hover:underline">
                        {h.title}
                      </Link>
                    ) : (
                      <a
                        href={h.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        {h.title}
                      </a>
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm">{h.snippet}</p>
                  {h.date && <p className="text-xs text-muted-foreground">{formatDate(h.date)}</p>}
                </li>
              ))}
            </ul>
            {hits.length === 0 && (
              <p className="text-sm text-muted-foreground">
                A busca cobre só o que já foi coletado de fontes oficiais e revisado. Alguns dados
                (como licitações e orçamento) aparecem depois da primeira coleta no servidor.
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
