import type { Metadata } from "next";
import Link from "next/link";
import { perCapita } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { AwaitingCollection } from "@/components/procurement";
import { formatMoney, formatPercent } from "@/components/rreo";
import { getIndicatorSeries, type IndicatorYear } from "@/lib/budget";
import { getIbgeOverview, type IbgeFigure } from "@/lib/ibge";
import { PageSection } from "@/components/page-layout";

export const metadata: Metadata = {
  title: "Indicadores",
  description:
    "Série anual de Gravataí: população, receita, impostos (ISS, IPTU, ITBI), gastos com saúde e educação e dívida, com a fonte de cada ano.",
};
export const dynamic = "force-dynamic";

const int = new Intl.NumberFormat("pt-BR");
const dec = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const billions = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function formatIbge(f: IbgeFigure) {
  if (f.unit === "pessoas") return `${int.format(f.value)} pessoas`;
  if (f.unit === "BRL") return `R$ ${billions.format(f.value / 1e9)} bilhões`;
  return `${dec.format(f.value)} ${f.unit}`;
}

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
  const [allSeries, ibge] = await Promise.all([
    getIndicatorSeries().catch(() => []),
    getIbgeOverview().catch(() => null),
  ]);
  const series = allSeries.slice(0, 6);
  const columns = [...new Set(series.map((y) => y.metrics.despesaColuna).filter(Boolean))];

  return (
    <>
      <PageHeader
        eyebrow="Dados"
        title="Indicadores"
        description="Como Gravataí evoluiu ano a ano em população, receita, impostos, saúde, educação e dívida. As contas são as publicadas pela Prefeitura no Tesouro Nacional; população, área e PIB vêm do IBGE."
      />
      <div className="container-page space-y-14 py-10 sm:space-y-20 sm:py-14">
        {ibge && <IbgeSection data={ibge} />}
        {series.length === 0 ? (
          <AwaitingCollection what="indicadores" source="SICONFI (Tesouro Nacional)" />
        ) : (
          <>
            <PageSection
              id="ano-a-ano"
              title="Ano a ano"
              description="Cada linha é um indicador; cada coluna, um ano. A última linha leva ao relatório oficial de cada ano."
            >
              <div
                role="region"
                aria-label="Indicadores por ano"
                tabIndex={0}
                className="data-plain"
              >
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th
                        scope="col"
                        className="sticky left-0 bg-surface p-3 text-left font-medium"
                      >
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
            </PageSection>

            <PageSection id="como-ler" title="Como ler">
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
            </PageSection>
          </>
        )}
      </div>
    </>
  );
}

function IbgeSection({ data }: { data: NonNullable<Awaited<ReturnType<typeof getIbgeOverview>>> }) {
  const pop = data.populationByYear.slice(0, 6);
  return (
    <PageSection
      id="ibge"
      title="Gravataí pelo IBGE"
      description="Números oficiais do Instituto Brasileiro de Geografia e Estatística, atualizados automaticamente pela API pública do IBGE."
    >
      <dl className="divide-y divide-border border-y border-border text-sm">
        {data.latest.map((f) => (
          <div
            key={f.key}
            className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3"
          >
            <dt className="font-medium">
              {f.label}
              <span className="block text-xs font-normal text-muted-foreground">
                {f.key === "ibge.populacao.censo" ? `Censo ${f.year}` : f.year}
                {" · "}
                <SourceLink href={f.sourceUrl} label="IBGE" />
              </span>
            </dt>
            <dd className="tabular-nums">{formatIbge(f)}</dd>
          </div>
        ))}
      </dl>
      {pop.length > 1 && (
        <p className="text-sm text-muted-foreground">
          Estimativas de população:{" "}
          {pop.map((p) => `${p.year}: ${int.format(p.value)}`).join(" · ")}. As estimativas são
          refeitas pelo IBGE depois de cada Censo; por isso podem diferir da população que o SICONFI
          usa na tabela abaixo.
        </p>
      )}
    </PageSection>
  );
}
