import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@g360/ui";
import { AttendanceTable } from "@/components/attendance";
import { ElectionVotesLine } from "@/components/election";
import { PageHeader } from "@/components/page-header";
import { ListLayout, ResultCount } from "@/components/page-layout";
import { AwaitingData, RepresentativeAvatar, TermLine } from "@/components/legislative";
import { MandateContracting } from "@/components/procurement";
import { getAttendanceSummaries, listActiveByOffice } from "@/lib/legislative";
import { contractingSince } from "@/lib/procurement";
import { withShare } from "@/lib/share-cards";

export const metadata: Metadata = withShare("vereadores", {
  title: "Vereadores",
  description:
    "Vereadores em exercício em Gravataí, com partido, mandato, canais institucionais e histórico de votação.",
});
export const dynamic = "force-dynamic";

export default async function CouncilorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; partido?: string; ordem?: string }>;
}) {
  const { q, partido, ordem } = await searchParams;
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
  // Vínculo por órgão e período: contratações da Câmara desde o início do mandato mais antigo em exercício.
  const legislatureStart = all.map((r) => r.term.startDate.toISOString().slice(0, 10)).sort()[0];
  const contracting = legislatureStart
    ? await contractingSince("camara", legislatureStart).catch(() => null)
    : null;
  const attendance = await getAttendanceSummaries(all.map((r) => r.id)).catch(
    () => new Map<string, never>(),
  );
  const hasVotes = all.some((r) => r.election?.votes != null);
  const byVotes = hasVotes && ordem === "votos";
  if (byVotes) {
    list.sort(
      (a, b) =>
        (b.election?.votes ?? -1) - (a.election?.votes ?? -1) ||
        a.ballotName.localeCompare(b.ballotName, "pt-BR"),
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Vereadores"
        description="Quem está em exercício na Câmara Municipal, com partido, mandato e o que cada um votou. Cada informação traz a fonte oficial."
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        {all.length === 0 ? (
          <AwaitingData what="perfis de vereadores" source="Câmara Municipal de Gravataí" />
        ) : (
          <>
            <ListLayout
              aside={
                <>
                  <ResultCount
                    value={list.length}
                    noun={list.length === 1 ? "vereador" : "vereadores"}
                    detail={`de ${all.length} em exercício`}
                  />
                  <form method="get" className="panel flex flex-wrap gap-2 p-3" role="search">
                    <label htmlFor="q" className="sr-only">
                      Buscar vereador
                    </label>
                    <input
                      id="q"
                      name="q"
                      defaultValue={q}
                      placeholder="Buscar por nome"
                      className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm sm:max-w-xs"
                    />
                    <label htmlFor="partido" className="sr-only">
                      Partido
                    </label>
                    <select
                      id="partido"
                      name="partido"
                      defaultValue={partido ?? ""}
                      className="h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm"
                    >
                      <option value="">Todos os partidos</option>
                      {parties.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                    {hasVotes && (
                      <>
                        <label htmlFor="ordem" className="sr-only">
                          Ordem
                        </label>
                        <select
                          id="ordem"
                          name="ordem"
                          defaultValue={byVotes ? "votos" : ""}
                          className="h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm"
                        >
                          <option value="">Ordem alfabética</option>
                          <option value="votos">Mais votados na eleição</option>
                        </select>
                      </>
                    )}
                    <button
                      type="submit"
                      className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
                    >
                      Filtrar
                    </button>
                  </form>
                </>
              }
            >
              <ul
                aria-label="Vereadores em exercício"
                className="grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-3"
              >
                {list.map((r) => (
                  <li key={r.id} className="border-b border-border">
                    <Link href={`/representantes/${r.slug}`} className="group block h-full">
                      <Card className="flex h-full items-center gap-4 rounded-none border-0 bg-transparent py-4 transition-colors group-hover:text-accent-strong group-focus-visible:ring-2 group-focus-visible:ring-ring">
                        <RepresentativeAvatar name={r.ballotName} photoUrl={r.photoUrl} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{r.ballotName}</span>
                          <span className="block text-sm text-muted-foreground">
                            <TermLine term={r.term} />
                          </span>
                          {r.election?.votes != null && (
                            <span className="block text-sm text-muted-foreground">
                              <ElectionVotesLine election={r.election} />
                            </span>
                          )}
                        </span>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
              {list.length === 0 && (
                <p className="text-muted-foreground">
                  Nenhum vereador encontrado com esses filtros.
                </p>
              )}
            </ListLayout>
            <AttendanceTable
              people={all.map((r) => ({
                id: r.id,
                slug: r.slug,
                ballotName: r.ballotName,
                summary: attendance.get(r.id),
              }))}
            />
            <MandateContracting data={contracting} />
          </>
        )}
      </div>
    </>
  );
}
