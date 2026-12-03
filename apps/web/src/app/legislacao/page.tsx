import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card } from "@g360/ui";
import { LAW_VALIDITY, formatDay, lawValidity, type LawValidity } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { AwaitingData, SourceLink, projectTitle } from "@/components/legislative";
import { listDecrees, listLaws } from "@/lib/legislative";

export const metadata: Metadata = {
  title: "Legislação",
  description:
    "Leis e decretos municipais de Gravataí, com ementa, datas, situação de vigência e link para o texto oficial.",
};
export const dynamic = "force-dynamic";

type Search = { tipo?: string; q?: string; ano?: string; especie?: string; pagina?: string };

const VALIDITY_TONE: Record<LawValidity, "success" | "danger" | "warning" | "neutral"> = {
  IN_FORCE: "success",
  REVOKED: "danger",
  NOT_YET: "warning",
  UNKNOWN: "neutral",
};

export default async function LegislationPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = sp.tipo === "decretos" ? "decretos" : "leis";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const year = Number(sp.ano) || undefined;
  const kind = tab === "leis" ? sp.especie?.slice(0, 60) || undefined : undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.pagina) || 1));
  const empty = { rows: [], total: 0, pages: 1, years: [] as number[], kinds: [] as string[] };
  const [laws, decrees] = await Promise.all([
    tab === "leis"
      ? listLaws({ q, year, kind, page }).catch(() => empty)
      : listLaws({ page: 1 }).catch(() => empty),
    tab === "decretos"
      ? listDecrees({ q, year, page }).catch(() => empty)
      : listDecrees({ page: 1 }).catch(() => empty),
  ]);
  const hasFilters = Boolean(q || year || kind);
  const current = tab === "leis" ? laws : decrees;
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (tab === "decretos") u.set("tipo", "decretos");
    if (q) u.set("q", q);
    if (year) u.set("ano", String(year));
    if (kind) u.set("especie", kind);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/legislacao?${s}` : "/legislacao";
  };
  const select = "h-11 rounded-xl border border-border bg-surface px-3 text-sm";
  const nothingAtAll = !hasFilters && laws.total === 0 && decrees.total === 0;

  return (
    <>
      <PageHeader
        eyebrow="Política"
        title="Legislação"
        description="Leis e decretos de Gravataí com a ementa, as datas informadas na publicação oficial e o link para o texto completo."
      />
      <div className="container-page space-y-6 py-8">
        {nothingAtAll ? (
          <AwaitingData what="leis e decretos" source="Diário Oficial e Câmara Municipal" />
        ) : (
          <>
            <nav aria-label="Tipo de norma" className="flex flex-wrap gap-2 text-sm">
              {(
                [
                  ["leis", "Leis", laws.total],
                  ["decretos", "Decretos", decrees.total],
                ] as const
              ).map(([key, label, total]) => (
                <Link
                  key={key}
                  href={key === "leis" ? "/legislacao" : "/legislacao?tipo=decretos"}
                  aria-current={tab === key ? "page" : undefined}
                  className="rounded-full border border-border px-3 py-1.5 hover:bg-muted aria-[current]:bg-foreground aria-[current]:text-background"
                >
                  {label}
                  {!hasFilters || tab !== key ? ` (${total.toLocaleString("pt-BR")})` : ""}
                </Link>
              ))}
            </nav>

            <form method="get" className="flex flex-wrap gap-2" role="search">
              {tab === "decretos" && <input type="hidden" name="tipo" value="decretos" />}
              <label htmlFor="q" className="sr-only">
                Buscar
              </label>
              <input
                id="q"
                name="q"
                defaultValue={q}
                placeholder="Ementa ou número"
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-sm sm:max-w-sm"
              />
              <label htmlFor="ano" className="sr-only">
                Ano
              </label>
              <select id="ano" name="ano" defaultValue={year ?? ""} className={select}>
                <option value="">Todos os anos</option>
                {current.years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              {tab === "leis" && laws.kinds.length > 1 && (
                <>
                  <label htmlFor="especie" className="sr-only">
                    Espécie
                  </label>
                  <select id="especie" name="especie" defaultValue={kind ?? ""} className={select}>
                    <option value="">Todas as espécies</option>
                    {laws.kinds.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </>
              )}
              <button
                type="submit"
                className="h-11 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
              >
                Filtrar
              </button>
            </form>

            <p className="text-sm text-muted-foreground" aria-live="polite">
              {current.total.toLocaleString("pt-BR")}{" "}
              {tab === "leis"
                ? current.total === 1
                  ? "lei"
                  : "leis"
                : current.total === 1
                  ? "decreto"
                  : "decretos"}
            </p>

            {tab === "leis" ? (
              <ul className="record-list">
                {laws.rows.map((l) => {
                  const v = lawValidity(l);
                  return (
                    <li key={l.id}>
                      <Card className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="font-semibold">
                            {l.kind} nº {l.number}/{l.year}
                          </h2>
                          <Badge tone={VALIDITY_TONE[v]}>{LAW_VALIDITY[v]}</Badge>
                        </div>
                        <p className="text-sm">{l.summary}</p>
                        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {l.sanctionedAt && (
                            <div>
                              <dt className="inline">Sanção: </dt>
                              <dd className="inline">{formatDay(l.sanctionedAt)}</dd>
                            </div>
                          )}
                          {l.publishedAt && (
                            <div>
                              <dt className="inline">Publicação: </dt>
                              <dd className="inline">{formatDay(l.publishedAt)}</dd>
                            </div>
                          )}
                          {l.effectiveFrom && (
                            <div>
                              <dt className="inline">Vigência desde: </dt>
                              <dd className="inline">{formatDay(l.effectiveFrom)}</dd>
                            </div>
                          )}
                          {l.revokedAt && (
                            <div>
                              <dt className="inline">Revogada em: </dt>
                              <dd className="inline">{formatDay(l.revokedAt)}</dd>
                            </div>
                          )}
                        </dl>
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          {l.project && (
                            <Link
                              href={`/projetos-de-lei/${l.project.id}`}
                              className="text-accent-strong underline"
                            >
                              Projeto de origem: {projectTitle(l.project)}
                            </Link>
                          )}
                          <SourceLink href={l.officialUrl} label="Texto oficial" />
                        </p>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="record-list">
                {decrees.rows.map((d) => (
                  <li key={d.id}>
                    <Card className="space-y-2 p-4">
                      <h2 className="font-semibold">
                        Decreto nº {d.number}/{d.year}
                      </h2>
                      <p className="text-sm">{d.summary}</p>
                      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {d.publishedAt && <span>Publicação: {formatDay(d.publishedAt)}</span>}
                        <SourceLink href={d.officialUrl} label="Texto oficial" />
                      </p>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
            {current.rows.length === 0 && (
              <p className="text-muted-foreground">Nada encontrado com esses filtros.</p>
            )}
            {current.pages > 1 && (
              <nav aria-label="Páginas" className="flex items-center gap-3 text-sm">
                {page > 1 && <Link href={link(page - 1)}>← Anteriores</Link>}
                <span className="text-muted-foreground">
                  Página {page} de {current.pages}
                </span>
                {page < current.pages && <Link href={link(page + 1)}>Próximos →</Link>}
              </nav>
            )}

            <section aria-labelledby="como-ler" className="space-y-2 border-t border-border pt-6">
              <h2 id="como-ler" className="text-lg font-semibold">
                Como ler
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>
                  Projeto de lei é a proposta em discussão. Depois de aprovada e sancionada, vira
                  lei publicada; a lei só produz efeitos a partir da data de vigência.
                </li>
                <li>
                  “Em vigor” e “Revogada” usam apenas as datas registradas na publicação oficial.
                  Quando a data de vigência não foi informada, mostramos “Vigência não informada” em
                  vez de supor.
                </li>
                <li>
                  O texto que vale é sempre o oficial. Use o link “Texto oficial” para conferir a
                  redação completa e eventuais alterações posteriores.
                </li>
              </ul>
            </section>
          </>
        )}
      </div>
    </>
  );
}
