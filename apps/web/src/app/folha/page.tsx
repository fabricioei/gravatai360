import type { Metadata } from "next";
import Link from "next/link";
import {
  PAY_CHECKED_AT,
  PAY_REFERENCES,
  PAY_REFERENCE_YEAR,
  formatBRL,
  formatDay,
  payReference,
  timesOf,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { formatShortBRL } from "@/components/home/hero";
import { formatPercent } from "@/components/rreo";
import { CostSplit, RoleBars, SourceLinks, formatTimes } from "@/components/payroll";
import { getPayrollOverview, periodLabel } from "@/lib/payroll";
import { getStaffSnapshot } from "@/lib/payments";
import { PageSection } from "@/components/page-layout";
import { withShare } from "@/lib/share-cards";
import { PageShare } from "@/components/page-share";

export const metadata: Metadata = withShare("folha", {
  title: "Quanto custa a folha de pagamento",
  description:
    "Quanto a Prefeitura e a Câmara de Gravataí gastam por mês com pessoal e quanto recebem prefeito, vereadores, secretários, cargos em comissão e professores, com a lei de cada valor.",
});
export const dynamic = "force-dynamic";

const ATENDE_PREFEITURA = "https://gravatai.atende.net/";
const ATENDE_CAMARA = "https://camaragravatai.atende.net/";

export default async function FolhaPage() {
  const [{ prefeitura, camara, monthlyTotal, samePeriod }, staff] = await Promise.all([
    getPayrollOverview(),
    getStaffSnapshot().catch(() => null),
  ]);
  const professor = payReference("professor")!;
  const politicos = PAY_REFERENCES.filter((r) => r.group === "politico");
  const cc = payReference("cc")!;
  const roles = [...politicos, cc, professor];
  const comparisons = [
    { label: "Prefeito", value: payReference("prefeito")!.min },
    { label: "Vereador", value: payReference("vereador")!.min },
    { label: "Maior CC (CC 10)", value: cc.max },
    { label: "Menor CC (CC 1)", value: cc.min },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Dinheiro público"
        title="Quanto custa a folha de pagamento"
        description="O gasto da Prefeitura e da Câmara com pessoal, e quanto a lei fixa para cada cargo, do prefeito ao professor. Sempre com a fonte oficial e a data de referência."
      >
        <PageShare
          path="/folha"
          title="Quanto custa a folha de pagamento"
          text="Quanto a Prefeitura e a Câmara de Gravataí gastam por mês com pessoal, e quanto a lei fixa para cada cargo:"
          imageBase="/imagem/folha"
        />
      </PageHeader>

      <div className="container-page space-y-20 py-10 sm:space-y-28 sm:py-14">
        {/* 1. Custo total */}
        <PageSection
          id="custo"
          label="Custo total"
          description={
            <>
              Custo total com pessoal: salários, encargos que o órgão paga sobre eles,
              aposentadorias e pensões. A média é o total de 12 meses dividido por 12, então já
              inclui 13º e férias.
            </>
          }
          title="Por mês, em média"
        >
          {!prefeitura && !camara ? (
            <p className="max-w-2xl border-t border-border pt-6 text-pretty leading-relaxed text-muted-foreground">
              O relatório de pessoal (RGF) ainda não foi coletado do Tesouro Nacional. Preferimos
              deixar este espaço vazio a mostrar um número sem conferência. Os valores por cargo,
              abaixo, vêm da lei e já estão disponíveis.
            </p>
          ) : (
            <div>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-0">
                <div className="fit-box flex flex-col justify-between rounded-[1.75rem] bg-accent-soft p-6 sm:p-8 lg:mr-8">
                  <div>
                    <p className="label-mono text-accent-strong">
                      {samePeriod ? "Prefeitura + Câmara" : "Prefeitura"}
                    </p>
                    <p className="fit-figure mt-3 font-semibold leading-none tracking-[-0.05em] tabular-nums [--fit-max:3rem] sm:[--fit-max:4rem]">
                      <data
                        value={monthlyTotal ?? prefeitura?.cost.monthlyAverage ?? 0}
                        title={formatBRL(monthlyTotal ?? prefeitura?.cost.monthlyAverage ?? 0)}
                      >
                        {formatShortBRL(monthlyTotal ?? prefeitura?.cost.monthlyAverage ?? 0)}
                      </data>
                    </p>
                    <p className="mt-2 text-foreground/75">por mês</p>
                  </div>
                  <p className="mt-6 text-sm text-foreground/75">
                    {periodLabel((prefeitura ?? camara)!.cost)}. Em 12 meses:{" "}
                    <span className="font-medium text-foreground tabular-nums">
                      {formatShortBRL(
                        (prefeitura?.cost.total12 ?? 0) + (samePeriod ? camara!.cost.total12 : 0),
                      )}
                    </span>
                    .
                  </p>
                </div>
                {[
                  { name: "Prefeitura", d: prefeitura },
                  { name: "Câmara de Vereadores", d: camara },
                ].map(({ name, d }) =>
                  d ? (
                    <div
                      key={name}
                      className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:px-8 lg:pt-2"
                    >
                      <p className="label-mono text-muted-foreground">{name}</p>
                      <p className="figure mt-3 text-3xl sm:text-4xl">
                        <data
                          value={d.cost.monthlyAverage}
                          title={formatBRL(d.cost.monthlyAverage)}
                        >
                          {formatShortBRL(d.cost.monthlyAverage)}
                        </data>
                        <span className="text-base font-normal text-muted-foreground"> /mês</span>
                      </p>
                      <div className="mt-5">
                        <CostSplit cost={d.cost} />
                      </div>
                      {d.cost.percentRcl !== null && d.cost.limitPercent !== null && (
                        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                          Pela Lei de Responsabilidade Fiscal, a despesa que conta para o limite foi{" "}
                          {formatPercent(d.cost.percentRcl)} da receita corrente líquida; o limite é{" "}
                          {formatPercent(d.cost.limitPercent)}.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div
                      key={name}
                      className="border-t border-border pt-6 text-sm text-muted-foreground lg:border-l lg:border-t-0 lg:px-8 lg:pt-2"
                    >
                      <p className="label-mono">{name}</p>
                      <p className="mt-3">Relatório deste período ainda não coletado.</p>
                    </div>
                  ),
                )}
              </div>
            </div>
          )}
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Fonte: Relatório de Gestão Fiscal (RGF), Anexo 01, entregue ao Tesouro Nacional no
            SICONFI
            {prefeitura && (
              <>
                {" "}
                (
                <a href={prefeitura.doc.url} className="underline underline-offset-4">
                  Prefeitura
                </a>
                {camara && (
                  <>
                    ,{" "}
                    <a href={camara.doc.url} className="underline underline-offset-4">
                      Câmara
                    </a>
                  </>
                )}
                )
              </>
            )}
            . É a despesa bruta com pessoal publicada pelo próprio órgão; a divisão por 12 é conta
            nossa. Detalhes e limites em{" "}
            <Link href="/transparencia/servidores" className="underline underline-offset-4">
              Servidores
            </Link>
            .
          </p>
        </PageSection>

        {/* 2. Cargos */}
        <PageSection
          id="cargos"
          label="Quanto a lei fixa"
          description={
            <>
              Valores mensais brutos (antes dos descontos) vigentes desde janeiro de{" "}
              {PAY_REFERENCE_YEAR}, como estão na lei ou no decreto. Gratificações, adicionais por
              tempo de serviço e outras vantagens pessoais não entram, porque mudam de pessoa para
              pessoa.
            </>
          }
          title="Quanto recebe cada cargo"
        >
          <RoleBars roles={roles} base={professor} />
        </PageSection>

        {/* 3. Comparação com o professor */}
        <PageSection
          id="comparar"
          label="Comparação"
          description={
            <>
              Cada valor dividido pelo vencimento inicial do professor (nível I-M, 20 horas por
              semana): {formatBRL(professor.min)}.
            </>
          }
          title="Cada salário ao lado do professor"
        >
          <ul
            data-stagger
            className="grid grid-cols-1 gap-x-8 border-t border-border sm:grid-cols-2 lg:grid-cols-4"
          >
            {comparisons.map((c) => {
              const t = timesOf(c.value, professor.min);
              return (
                <li key={c.label} className="border-b border-border py-6 sm:py-8">
                  <p className="label-mono text-muted-foreground">{c.label}</p>
                  <p className="mt-3 text-5xl font-semibold tracking-[-0.05em] tabular-nums">
                    {t !== null ? formatTimes(t) : "—"}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground tabular-nums">
                    {formatBRL(c.value)}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Conta nossa, com os valores da lei. A tabela do professor é para 20 horas semanais;
            prefeito, vice, secretários e vereadores não têm jornada em horas. O professor no último
            nível (V-M) recebe {formatBRL(professor.max)} de vencimento básico.
          </p>
        </PageSection>

        {/* 4. Faixas */}
        <PageSection id="faixas" title="Todas as faixas publicadas">
          <div className="grid grid-cols-1 gap-x-16 lg:grid-cols-2">
            {[cc, professor].map((r) => (
              <details key={r.id} className="border-y border-border">
                <summary className="min-h-11 cursor-pointer py-4 font-medium">
                  {r.role}: {r.steps!.length} faixas
                </summary>
                <table className="w-full border-t border-border text-left text-sm">
                  <caption className="sr-only">Faixas de {r.role}</caption>
                  <thead className="data-head">
                    <tr>
                      <th scope="col" className="py-2 font-medium">
                        {r.id === "cc" ? "Padrão" : "Nível"}
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Valor mensal
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.steps!.map((s) => (
                      <tr key={s.code} className="border-t border-border">
                        <th scope="row" className="py-2 font-normal">
                          {s.code}
                        </th>
                        <td className="py-2 text-right tabular-nums">{formatBRL(s.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="label-mono border-t border-border py-3 text-muted-foreground">
                  Fonte: <SourceLinks sources={r.sources} />
                </p>
              </details>
            ))}
          </div>
        </PageSection>

        {staff && (
          <PageSection
            id="quadro"
            label="Quadro de pessoal"
            title={`${staff.lidos.toLocaleString("pt-BR")} pessoas trabalhando na Prefeitura`}
            description={
              <>
                Quantas pessoas ocupam cada cargo (trabalhando ou afastadas) e o salário base do
                cargo, sem vantagens. Leitura de {staff.dataReferencia} na API de dados abertos de
                pessoal do Portal da Transparência. Não mostramos nomes.
              </>
            }
          >
            <div className="data-plain" role="region" aria-label="Cargos com rolagem" tabIndex={0}>
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="sr-only">Pessoas por cargo e salário base</caption>
                <thead className="data-head">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Cargo
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Pessoas
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Salário base (mediana)
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Faixa
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {staff.cargos.slice(0, 40).map((c) => (
                    <tr key={c.cargo} className="border-t border-border">
                      <th scope="row" className="px-3 py-2 font-normal">
                        {c.cargo}
                        {c.afastados > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {c.afastados} afastado{c.afastados === 1 ? "" : "s"}
                          </span>
                        )}
                      </th>
                      <td className="px-3 py-2 text-right tabular-nums">{c.total}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.salarioBase ? formatBRL(c.salarioBase.mediana) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                        {c.salarioBase && c.salarioBase.min !== c.salarioBase.max
                          ? `${formatBRL(c.salarioBase.min)} a ${formatBRL(c.salarioBase.max)}`
                          : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              {staff.cargos.length > 40
                ? `Os 40 cargos com mais pessoas, de ${staff.cargos.length}. `
                : ""}
              Salário base é o vencimento do cargo, sem gratificações, adicionais e descontos.
              Fonte:{" "}
              <a href={staff.url} className="underline underline-offset-4">
                Portal da Transparência da Prefeitura
              </a>
              .
            </p>
          </PageSection>
        )}

        {/* 5. Limites */}
        <PageSection id="limites" title="O que esta página ainda não mostra">
          <ul className="list-disc space-y-2 pl-5 text-pretty leading-relaxed text-muted-foreground">
            <li>
              {staff
                ? "A média do que cada grupo recebe de fato, com as vantagens."
                : "Quantas pessoas ocupam cada cargo e a média do que cada grupo recebe de fato, com as vantagens."}{" "}
              Esses dados estão nos portais de transparência da{" "}
              <a href={ATENDE_PREFEITURA} className="underline underline-offset-4">
                Prefeitura
              </a>{" "}
              e da{" "}
              <a href={ATENDE_CAMARA} className="underline underline-offset-4">
                Câmara
              </a>
              , que não permitem leitura automática. O caminho para trazê-los é um pedido pela Lei
              de Acesso à Informação ou um arquivo oficial, importado aqui com revisão.
            </li>
            <li>
              Salários dos servidores da Câmara e cargos em comissão da Câmara, que seguem tabelas
              próprias do Legislativo.
            </li>
            <li>Salário individual de cada servidor, que continua na fonte oficial.</li>
          </ul>
          <p className="text-xs text-muted-foreground">
            Valores por cargo conferidos no Portal de Legislação do Município em{" "}
            {formatDay(new Date(`${PAY_CHECKED_AT}T12:00:00Z`))}. Achou um erro?{" "}
            <Link href="/correcoes" className="underline underline-offset-4">
              Peça uma correção
            </Link>
            .
          </p>
        </PageSection>
      </div>
    </>
  );
}
