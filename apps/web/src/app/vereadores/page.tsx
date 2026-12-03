import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { PageHeader } from "@/components/page-header";
import { AwaitingData, RepresentativeAvatar, TermLine } from "@/components/legislative";
import { listActiveByOffice } from "@/lib/legislative";

export const metadata: Metadata = {
  title: "Vereadores",
  description:
    "Vereadores em exercício em Gravataí, com partido, mandato, canais institucionais e histórico de votação.",
};
export const dynamic = "force-dynamic";

export default async function CouncilorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; partido?: string }>;
}) {
  const { q, partido } = await searchParams;
  const all = await listActiveByOffice(["COUNCILOR"]).catch(() => []);
  const query = (q ?? "").trim().toLocaleLowerCase("pt-BR").slice(0, 80);
  const parties = [
    ...new Set(all.map((r) => r.term.party?.acronym).filter(Boolean)),
  ].sort() as string[];
  const list = all.filter(
    (r) =>
      (!query ||
        r.ballotName.toLocaleLowerCase("pt-BR").includes(query) ||
        r.fullName.toLocaleLowerCase("pt-BR").includes(query)) &&
      (!partido || r.term.party?.acronym === partido),
  );

  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Vereadores"
        description="Quem está em exercício na Câmara Municipal, com partido, mandato e o que cada um votou. Cada informação traz a fonte oficial."
      />
      <div className="container-page space-y-6 py-8">
        {all.length === 0 ? (
          <AwaitingData what="perfis de vereadores" source="Câmara Municipal de Gravataí" />
        ) : (
          <>
            <form method="get" className="flex flex-wrap gap-2" role="search">
              <label htmlFor="q" className="sr-only">
                Buscar vereador
              </label>
              <input
                id="q"
                name="q"
                defaultValue={q}
                placeholder="Buscar por nome"
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-sm sm:max-w-xs"
              />
              <label htmlFor="partido" className="sr-only">
                Partido
              </label>
              <select
                id="partido"
                name="partido"
                defaultValue={partido ?? ""}
                className="h-11 rounded-xl border border-border bg-surface px-3 text-sm"
              >
                <option value="">Todos os partidos</option>
                {parties.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <button
                type="submit"
                className="h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
              >
                Filtrar
              </button>
            </form>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {list.length} de {all.length} vereadores em exercício
            </p>
            <ul className="record-list grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={`/representantes/${r.slug}`} className="group block h-full">
                    <Card className="flex h-full items-center gap-4 p-4 transition-colors group-hover:border-accent group-focus-visible:ring-2 group-focus-visible:ring-ring">
                      <RepresentativeAvatar name={r.ballotName} photoUrl={r.photoUrl} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{r.ballotName}</span>
                        <span className="block text-sm text-muted-foreground">
                          <TermLine term={r.term} />
                        </span>
                      </span>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
            {list.length === 0 && (
              <p className="text-muted-foreground">Nenhum vereador encontrado com esses filtros.</p>
            )}
          </>
        )}
      </div>
    </>
  );
}
