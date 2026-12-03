import type { Metadata } from "next";
import Link from "next/link";
import { cityMetrics, perCapita, type CityMetrics } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { AwaitingCollection, OfficialDataNote } from "@/components/procurement";
import { formatMoney, formatPercent } from "@/components/rreo";
import { getComparison } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Comparar cidades",
  description:
    "Gravataí ao lado de Cachoeirinha, Canoas, Portão, Novo Hamburgo, São Leopoldo e Viamão: receita, impostos, saúde e educação por habitante e dívida, com dados do Tesouro Nacional.",
};
export const dynamic = "force-dynamic";

const HOME = "4309209";
const int = new Intl.NumberFormat("pt-BR");

const METRICS = [
  { key: "receita", label: "Receita por habitante", short: "Receita/hab." },
  { key: "impostos", label: "Impostos por habitante", short: "Impostos/hab." },
  { key: "saude", label: "Saúde por habitante", short: "Saúde/hab." },
  { key: "educacao", label: "Educação por habitante", short: "Educação/hab." },
  { key: "divida", label: "Dívida líquida / receita", short: "Dívida/receita" },
] as const;
type MetricKey = (typeof METRICS)[number]["key"];

function value(m: CityMetrics, key: MetricKey): number | null {
  if (key === "divida") return m.dividaPct;
  return perCapita(m[key], m.populacao);
}

export default async function CompararCidadesPage({
  searchParams,
}: {
  searchParams: Promise<{ ordem?: string; ano?: string }>;
}) {
  const sp = await searchParams;
  const ordem: MetricKey = METRICS.some((x) => x.key === sp.ordem)
    ? (sp.ordem as MetricKey)
    : "receita";
  const { years, cities } = await getComparison(Number(sp.ano) || undefined).catch(() => ({
    years: [] as number[],
    cities: [],
  }));
  const rows = cities
    .map((c) =>
      Object.assign(c, {
        m: cityMetrics({
          rreo01: c.docs.rreo01?.rows,
          rreo02: c.docs.rreo02?.rows,
          rgf02: c.docs.rgf02?.rows,
        }),
      }),
    )
    .sort((a, b) => (value(b.m, ordem) ?? -Infinity) - (value(a.m, ordem) ?? -Infinity));
  const year = rows[0]?.exercicio;
  const expenseColumns = [...new Set(rows.map((r) => r.m.despesaColuna).filter(Boolean))];
  const sortLabel = METRICS.find((x) => x.key === ordem)!.label;

  return (
    <>
      <PageHeader
        eyebrow="Dados"
        title="Comparar cidades"
        description="Gravataí ao lado de Cachoeirinha, Canoas, Portão, Novo Hamburgo, São Leopoldo e Viamão, com o fechamento do ano que cada prefeitura entregou ao Tesouro Nacional (SICONFI)."
      />
      <div className="container-page space-y-8 py-8">
        {rows.length === 0 || !year ? (
          <AwaitingCollection what="fechamentos anuais" source="SICONFI, do Tesouro Nacional" />
        ) : (
          <>
            <nav aria-label="Ordenar por" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Ordenar por:</span>
              {METRICS.map((x) => (
                <Link
                  key={x.key}
                  href={`/comparar-cidades?ordem=${x.key}${sp.ano ? `&ano=${year}` : ""}`}
                  aria-current={x.key === ordem ? "true" : undefined}
                  className={
                    x.key === ordem
                      ? "inline-flex min-h-11 items-center rounded-lg border border-foreground px-3 font-medium"
                      : "inline-flex min-h-11 items-center rounded-lg border border-border px-3 hover:bg-muted"
                  }
                >
                  {x.label}
                </Link>
              ))}
            </nav>

            <section aria-labelledby="tabela" className="space-y-3">
              <h2 id="tabela" className="text-xl font-semibold">
                Ano de {year}, ordenado por {sortLabel.toLowerCase()}
              </h2>
              <div
                className="overflow-x-auto rounded-xl border border-border"
                role="region"
                aria-label="Comparação entre cidades com rolagem"
                tabIndex={0}
              >
                <table className="w-full min-w-[760px] text-left text-sm">
                  <caption className="sr-only">
                    Comparação entre Gravataí e cidades vizinhas no ano de {year}
                  </caption>
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Cidade
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        População
                      </th>
                      {METRICS.map((x) => (
                        <th
                          key={x.key}
                          scope="col"
                          className="px-3 py-2 text-right font-medium"
                          aria-sort={x.key === ordem ? "descending" : undefined}
                        >
                          {x.short}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c) => {
                      const home = c.ibge === HOME;
                      return (
                        <tr
                          key={c.ibge}
                          className={
                            home ? "border-t border-border bg-muted/60" : "border-t border-border"
                          }
                        >
                          <th
                            scope="row"
                            className={home ? "px-3 py-2 font-semibold" : "px-3 py-2 font-normal"}
                          >
                            {c.nome}
                          </th>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {c.m.populacao === null ? "—" : int.format(c.m.populacao)}
                          </td>
                          {METRICS.map((x) => (
                            <td
                              key={x.key}
                              className={
                                x.key === ordem
                                  ? "px-3 py-2 text-right font-medium tabular-nums"
                                  : "px-3 py-2 text-right tabular-nums"
                              }
                            >
                              {x.key === "divida"
                                ? formatPercent(c.m.dividaPct)
                                : formatMoney(value(c.m, x.key))}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="como-ler" className="space-y-2 text-sm text-muted-foreground">
              <h2 id="como-ler" className="text-base font-semibold text-foreground">
                Como ler
              </h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  “Por habitante” é a única conta feita por nós: o valor do relatório dividido pela
                  população que o próprio SICONFI informa para cada cidade.
                </li>
                <li>
                  Receita e impostos: arrecadado no ano (RREO, Anexo 01, 6º bimestre). Saúde e
                  educação: coluna “{expenseColumns.join("” / “") || "—"}” do RREO, Anexo 02.
                </li>
                <li>
                  Dívida: percentual da dívida consolidada líquida sobre a receita corrente líquida
                  ajustada, informado no RGF do fim do ano.
                </li>
                <li>
                  Cidades com tamanhos, economias e serviços diferentes não são “melhores” ou
                  “piores” só por um número. Um traço (—) significa que a cidade não entregou esse
                  relatório ao Tesouro até a coleta.
                </li>
              </ul>
              {years.length > 1 && (
                <p>
                  Outros anos:{" "}
                  {years
                    .filter((y) => y !== year)
                    .map((y, i) => (
                      <span key={y}>
                        {i > 0 && ", "}
                        <Link
                          className="underline"
                          href={`/comparar-cidades?ano=${y}&ordem=${ordem}`}
                        >
                          {y}
                        </Link>
                      </span>
                    ))}
                </p>
              )}
            </section>

            <section aria-labelledby="fontes" className="space-y-2">
              <h2 id="fontes" className="text-base font-semibold">
                Fontes por cidade
              </h2>
              <ul className="space-y-1 text-sm">
                {rows.map((c) => (
                  <li key={c.ibge} className="flex flex-wrap gap-x-3 gap-y-1">
                    <span className="font-medium">{c.nome}:</span>
                    {c.docs.rreo01 && <SourceLink href={c.docs.rreo01.url} label="RREO Anexo 01" />}
                    {c.docs.rreo02 && <SourceLink href={c.docs.rreo02.url} label="RREO Anexo 02" />}
                    {c.docs.rgf02 && <SourceLink href={c.docs.rgf02.url} label="RGF Anexo 02" />}
                  </li>
                ))}
              </ul>
              <OfficialDataNote
                source="SICONFI (Tesouro Nacional)"
                collectedAt={rows.reduce(
                  (a, c) => (c.collectedAt > a ? c.collectedAt : a),
                  rows[0]!.collectedAt,
                )}
              />
            </section>
          </>
        )}
      </div>
    </>
  );
}
