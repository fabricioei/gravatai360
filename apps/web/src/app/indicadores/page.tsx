import type { Metadata } from "next";
import Link from "next/link";
import { perCapita } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { AwaitingCollection } from "@/components/procurement";
import { formatMoney, formatPercent } from "@/components/rreo";
import { getIndicatorSeries, type IndicatorYear } from "@/lib/budget";

export const metadata: Metadata = {
  title: "Indicadores",
  description:
    "Série anual de Gravataí: população, receita, impostos (ISS, IPTU, ITBI), gastos com saúde e educação e dívida, com a fonte de cada ano.",
};
export const dynamic = "force-dynamic";

const int = new Intl.NumberFormat("pt-BR");

const ROWS: {
  key: string;
  label: string;
  note?: string;
  get: (y: IndicatorYear) => number | null;
  fmt: (v: number | null) => string;
}[] = [
  {
    key: "pop",
    label: "População",
    note: "estimativa usada pelo SICONFI",
    get: (y) => y.populacao,
    fmt: (v) => (v === null ? "—" : int.format(v)),
  },
  {
    key: "receita",
    label: "Receita arrecadada no ano",
    note: "RREO Anexo 01, até o 6º bimestre",
    get: (y) => y.metrics.receita,
    fmt: formatMoney,
  },
  {
    key: "receitaHab",
    label: "Receita por habitante",
    note: "cálculo do portal: receita ÷ população",
    get: (y) => perCapita(y.metrics.receita, y.populacao),
    fmt: formatMoney,
  },
  {
    key: "impostos",
    label: "Impostos arrecadados",
    note: "RREO Anexo 01",
    get: (y) => y.metrics.impostos,
    fmt: formatMoney,
  },
  { key: "iss", label: "ISS", note: "DCA, receita bruta", get: (y) => y.iss, fmt: formatMoney },
  { key: "iptu", label: "IPTU", note: "DCA, receita bruta", get: (y) => y.iptu, fmt: formatMoney },
  { key: "itbi", label: "ITBI", note: "DCA, receita bruta", get: (y) => y.itbi, fmt: formatMoney },
  {
    key: "saude",
    label: "Gasto com saúde",
    note: "RREO Anexo 02",
    get: (y) => y.metrics.saude,
    fmt: formatMoney,
  },
  {
    key: "educacao",
    label: "Gasto com educação",
    note: "RREO Anexo 02",
    get: (y) => y.metrics.educacao,
    fmt: formatMoney,
  },
  {
    key: "divida",
    label: "Dívida líquida sobre a receita corrente líquida",
    note: "RGF Anexo 02, último período do ano",
    get: (y) => y.metrics.dividaPct,
    fmt: formatPercent,
  },
];

export default async function IndicatorsPage() {
  const series = (await getIndicatorSeries().catch(() => [])).slice(0, 6);
  const columns = [...new Set(series.map((y) => y.metrics.despesaColuna).filter(Boolean))];

  return (
    <>
      <PageHeader
        eyebrow="Dados"
        title="Indicadores"
        description="Como Gravataí evoluiu ano a ano em população, receita, impostos, saúde, educação e dívida. Todos os números são os publicados pela Prefeitura no Tesouro Nacional."
      />
      <div className="container-page space-y-6 py-8">
        {series.length === 0 ? (
          <AwaitingCollection what="indicadores" source="SICONFI (Tesouro Nacional)" />
        ) : (
          <>
            <div
              role="region"
              aria-label="Indicadores por ano"
              tabIndex={0}
              className="overflow-x-auto rounded-xl border border-border bg-surface"
            >
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="sticky left-0 bg-surface p-3 text-left font-medium">
                      Indicador
                    </th>
                    {series.map((y) => (
                      <th key={y.exercicio} scope="col" className="p-3 text-right font-medium">
                        {y.exercicio}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ROWS.map((r) => (
                    <tr key={r.key}>
                      <th
                        scope="row"
                        className="sticky left-0 bg-surface p-3 text-left align-top font-medium"
                      >
                        {r.label}
                        {r.note && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {r.note}
                          </span>
                        )}
                      </th>
                      {series.map((y) => (
                        <td key={y.exercicio} className="p-3 text-right align-top tabular-nums">
                          {r.fmt(r.get(y))}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th
                      scope="row"
                      className="sticky left-0 bg-surface p-3 text-left align-top font-medium"
                    >
                      Fontes
                    </th>
                    {series.map((y) => (
                      <td key={y.exercicio} className="space-y-1 p-3 text-right align-top">
                        {y.sources.length === 0
                          ? "—"
                          : y.sources.map((s) => (
                              <span key={s.label} className="block">
                                <SourceLink href={s.url} label={s.label} />
                              </span>
                            ))}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <section aria-labelledby="como-ler" className="space-y-2 border-t border-border pt-6">
              <h2 id="como-ler" className="text-lg font-semibold">
                Como ler
              </h2>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>
                  Valores nominais, em reais de cada ano, sem correção pela inflação. Comparar anos
                  distantes exige considerar a inflação do período.
                </li>
                <li>
                  “—” significa que o relatório daquele ano ainda não foi coletado ou não traz a
                  conta. Não estimamos valores que faltam.
                </li>
                {columns.length > 0 && (
                  <li>
                    Saúde e educação usam a coluna “{columns.join("” / “")}” do RREO Anexo 02.
                  </li>
                )}
                <li>
                  O único cálculo do portal é a receita por habitante (receita dividida pela
                  população informada pelo SICONFI).
                </li>
              </ul>
              <p className="text-sm">
                <Link href="/comparar-cidades" className="text-accent-strong underline">
                  Comparar com cidades vizinhas
                </Link>{" "}
                ·{" "}
                <Link href="/transparencia" className="text-accent-strong underline">
                  Ver as contas em detalhe
                </Link>
              </p>
            </section>
          </>
        )}
      </div>
    </>
  );
}
