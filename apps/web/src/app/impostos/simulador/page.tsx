import type { Metadata } from "next";
import Link from "next/link";
import {
  IPTU_CALENDAR,
  IPTU_EXEMPTION_LIMIT_UFM,
  IPTU_GOOD_PAYER,
  IPTU_KINDS,
  TAX_SERVICES,
  TAX_SOURCES,
  TaxInputError,
  UFM,
  applyDiscounts,
  estimateIptuChange,
  formatRate,
  iptuKind,
  parseReais,
  type IptuChange,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { Ext, TaxSources, longDay, reais } from "@/components/tax";
import { getPublishedIptuRule } from "@/lib/tax";
import { withShare } from "@/lib/share-cards";
import { PageShare } from "@/components/page-share";

export const metadata: Metadata = withShare("simulador", {
  title: "Simulador de IPTU 2027",
  description:
    "Quanto vai ser o seu IPTU em 2027 com a nova planta de valores de Gravataí: conta faixa por faixa, transição até 2030 e descontos, com a lei de cada regra.",
});
export const dynamic = "force-dynamic";

type Search = Record<string, string | undefined>;
const field =
  "h-12 w-full rounded-2xl border border-border bg-surface px-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const cal = IPTU_CALENDAR;

export default async function IptuSimulatorPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const published = await getPublishedIptuRule().catch(() => null);

  const kind = iptuKind(sp.tipo ?? "") ?? IPTU_KINDS[0]!;
  const payer = IPTU_GOOD_PAYER.find((g) => String(g.years) === sp.pagador) ?? IPTU_GOOD_PAYER[0];
  const single = sp.cota === "1";
  let change: IptuChange | null = null;
  let error: string | null = null;
  if (sp.valor !== undefined) {
    try {
      const novo = parseReais(sp.valor, "o valor venal de 2027");
      const antigo = sp.antigo?.trim() ? parseReais(sp.antigo, "o valor venal de 2026") : null;
      change = estimateIptuChange(kind.key, novo, antigo);
    } catch (e) {
      if (e instanceof TaxInputError) error = e.message;
      else throw e;
    }
  }
  const tax2027 = change ? (change.years[0]?.taxCents ?? change.integral.taxCents) : null;
  const withPayer = tax2027 !== null ? applyDiscounts(tax2027, [payer.discount]) : null;
  const withSingle =
    withPayer && single ? applyDiscounts(withPayer.afterCents, [cal.singlePayment.discount]) : null;
  const final = withSingle?.afterCents ?? withPayer?.afterCents ?? null;
  const ref = change?.reference ?? null;
  const delta = change && ref && tax2027 !== null ? tax2027 - ref.taxCents : null;
  const mayBeExempt =
    change !== null &&
    change.integral.valorVenalUfm <= IPTU_EXEMPTION_LIMIT_UFM &&
    (kind.key === "residencial" || kind.key === "nao_residencial");

  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="Simulador de IPTU 2027"
        description="Com a nova planta de valores, o IPTU de cada imóvel muda. Digite o valor venal do carnê e veja a conta, a comparação com 2026 e a transição até 2030. É uma estimativa: vale sempre a guia da Prefeitura."
      >
        <PageShare
          path="/impostos/simulador"
          title="Simulador de IPTU 2027"
          text="Quanto pode ficar o IPTU 2027 em Gravataí com a nova planta de valores. Simule com o valor venal do carnê:"
          imageBase="/imagem/simulador"
        />
      </PageHeader>
      <div className="container-page grid grid-cols-1 gap-6 py-8 sm:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <form
          method="get"
          className="panel h-fit space-y-6 p-5 sm:p-8"
          aria-describedby="sim-ajuda"
        >
          <p id="sim-ajuda" className="text-sm leading-relaxed text-muted-foreground">
            O valor venal está no carnê do IPTU e na guia do autoatendimento. Nada do que você
            digita é guardado.
          </p>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">Que tipo de imóvel?</legend>
            {IPTU_KINDS.map((k) => (
              <label
                key={k.key}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface p-3.5 has-[:checked]:border-foreground has-[:checked]:ring-1 has-[:checked]:ring-foreground"
              >
                <input
                  type="radio"
                  name="tipo"
                  value={k.key}
                  defaultChecked={k.key === kind.key}
                  className="mt-1 size-4 accent-[var(--foreground)]"
                />
                <span>
                  <span className="block text-sm font-medium">{k.label}</span>
                  <span className="block text-xs text-muted-foreground">{k.help}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="valor" className="text-sm font-semibold">
              Valor venal no carnê de 2027 (R$)
            </label>
            <input
              id="valor"
              name="valor"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Ex.: 180.000,00"
              defaultValue={sp.valor ?? ""}
              aria-describedby="valor-ajuda"
              className={field}
              required
            />
            <p id="valor-ajuda" className="text-xs text-muted-foreground">
              Já calculado com a nova planta. Se ainda não recebeu o carnê de 2027, emita a guia no
              autoatendimento.
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="antigo" className="text-sm font-semibold">
              Valor venal no carnê de 2026 (R$, opcional)
            </label>
            <input
              id="antigo"
              name="antigo"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Ex.: 120.000,00"
              defaultValue={sp.antigo ?? ""}
              aria-describedby="antigo-ajuda"
              className={field}
            />
            <p id="antigo-ajuda" className="text-xs text-muted-foreground">
              Serve para comparar com as regras antigas e calcular a transição.
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="pagador" className="text-sm font-semibold">
              Pagou o IPTU em dia nos anos anteriores?
            </label>
            <select
              id="pagador"
              name="pagador"
              defaultValue={String(payer.years)}
              className={field}
            >
              {IPTU_GOOD_PAYER.map((g) => (
                <option key={g.years} value={g.years}>
                  {g.label}
                  {g.discount !== "0" ? ` (−${formatRate(g.discount)})` : ""}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="cota"
              value="1"
              defaultChecked={single}
              className="mt-0.5 size-5 accent-[var(--foreground)]"
            />
            <span>
              Vou pagar em cota única até {longDay(cal.singlePayment.until)} (−
              {formatRate(cal.singlePayment.discount)})
            </span>
          </label>
          <button
            type="submit"
            className="press h-12 w-full rounded-full bg-foreground px-6 text-base font-medium text-background"
          >
            Calcular
          </button>
        </form>

        <section aria-labelledby="resultado" aria-live="polite" className="space-y-6">
          <h2 id="resultado" className="section-title">
            Resultado
          </h2>
          {error && (
            <p role="alert" className="rounded-2xl bg-muted p-4 text-danger">
              {error}
            </p>
          )}
          {!change && !error && (
            <p className="border-t border-border pt-6 leading-relaxed text-muted-foreground">
              Escolha o tipo do imóvel, digite o valor venal e toque em Calcular. A conta aparece
              aqui, faixa por faixa.
            </p>
          )}
          {change && withPayer && final !== null && tax2027 !== null && (
            <>
              <div className="rounded-[1.75rem] bg-accent-soft">
                <div className="p-6 sm:p-8">
                  <p className="label-mono text-accent-strong">
                    Estimativa · IPTU {cal.fiscalYear}
                  </p>
                  <p className="mt-5 text-sm text-muted-foreground">
                    {single ? "Pagando em cota única" : "Valor do ano, com os seus descontos"}
                  </p>
                  <p className="mt-1 text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">
                    {reais(final)}
                  </p>
                  {!single && (
                    <p className="mt-3 text-muted-foreground">
                      ou {cal.installments.length} parcelas de cerca de{" "}
                      <strong className="text-foreground tabular-nums">
                        {reais(withPayer.afterCents / BigInt(cal.installments.length))}
                      </strong>
                    </p>
                  )}
                  {ref && delta !== null && (
                    <p className="mt-4 text-sm">
                      Pelas regras de 2026, o imposto seria{" "}
                      <strong className="tabular-nums">{reais(ref.taxCents)}</strong> (sem
                      descontos).{" "}
                      {delta === 0n ? (
                        "Não muda."
                      ) : delta > 0n ? (
                        <>
                          Em 2027 sobe <strong className="tabular-nums">{reais(delta)}</strong>.
                        </>
                      ) : (
                        <>
                          Em 2027 cai <strong className="tabular-nums">{reais(-delta)}</strong>.
                        </>
                      )}
                    </p>
                  )}
                  <p className="mt-4 text-xs text-muted-foreground">
                    Só o imposto. A taxa de coleta de lixo vem no mesmo carnê e não entra nesta
                    conta.
                  </p>
                </div>
              </div>

              {change.years.length > 0 && (
                <div
                  className="data-plain"
                  role="region"
                  aria-label="Transição até 2030"
                  tabIndex={0}
                >
                  <table className="w-full min-w-[420px] text-sm">
                    <caption className="pb-3 pt-5 text-left">
                      <span className="block text-base font-semibold tracking-[-0.02em]">
                        {change.increaseCents > 0n
                          ? "O aumento entra aos poucos"
                          : "O imposto cai já em 2027"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {change.increaseCents > 0n
                          ? "A lei manda somar só uma parte do aumento por ano (art. 186-A). Sem descontos e sem correção da UFM."
                          : "Quando o novo imposto é menor, a redução vale inteira desde o primeiro ano (art. 186-A, § 3º)."}
                      </span>
                    </caption>
                    <thead className="data-head text-left">
                      <tr>
                        <th scope="col" className="p-3">
                          Ano
                        </th>
                        {change.increaseCents > 0n && (
                          <th scope="col" className="p-3 text-right">
                            Parte do aumento
                          </th>
                        )}
                        <th scope="col" className="p-3 text-right">
                          Imposto
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {ref && (
                        <tr className="text-muted-foreground">
                          <th scope="row" className="p-3 text-left font-normal">
                            2026 (regras antigas)
                          </th>
                          {change.increaseCents > 0n && <td className="p-3 text-right">—</td>}
                          <td className="p-3 text-right tabular-nums">{reais(ref.taxCents)}</td>
                        </tr>
                      )}
                      {change.years.map((y) => (
                        <tr key={y.year}>
                          <th scope="row" className="p-3 text-left font-medium">
                            {y.year}
                          </th>
                          {change.increaseCents > 0n && (
                            <td className="p-3 text-right tabular-nums">{formatRate(y.share)}</td>
                          )}
                          <td className="p-3 text-right tabular-nums">{reais(y.taxCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div
                className="data-plain"
                role="region"
                aria-label="Conta faixa por faixa"
                tabIndex={0}
              >
                <table className="w-full min-w-[480px] text-sm">
                  <caption className="pb-3 pt-5 text-left">
                    <span className="block text-base font-semibold tracking-[-0.02em]">
                      A conta com as novas alíquotas, faixa por faixa
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Valor venal de 2027: {reais(change.integral.valorVenalCents)}
                    </span>
                  </caption>
                  <thead className="data-head text-left">
                    <tr>
                      <th scope="col" className="p-3">
                        Parte do valor venal
                      </th>
                      <th scope="col" className="p-3 text-right">
                        Alíquota
                      </th>
                      <th scope="col" className="p-3 text-right">
                        Imposto
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {change.integral.steps.map((s, i) => (
                      <tr key={i}>
                        <td className="p-3 tabular-nums">
                          {reais(s.baseCents)}
                          <span className="block text-xs text-muted-foreground">
                            {s.toCents === null
                              ? `acima de ${reais(s.fromCents)}`
                              : `de ${reais(s.fromCents)} a ${reais(s.toCents)}`}
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums">{formatRate(s.rate)}</td>
                        <td className="p-3 text-right tabular-nums">{reais(s.taxCents)}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold">
                      <th scope="row" className="p-3 text-left">
                        Imposto integral (nova planta)
                      </th>
                      <td />
                      <td className="p-3 text-right tabular-nums">
                        {reais(change.integral.taxCents)}
                      </td>
                    </tr>
                    {change.increaseCents > 0n && (
                      <tr>
                        <th scope="row" className="p-3 text-left font-normal">
                          Imposto de 2027 com a transição
                        </th>
                        <td className="p-3 text-right tabular-nums">25%</td>
                        <td className="p-3 text-right tabular-nums">{reais(tax2027)}</td>
                      </tr>
                    )}
                    {withPayer.parts.map((p) => (
                      <tr key={`p${p.rate}`}>
                        <th scope="row" className="p-3 text-left font-normal">
                          Desconto bom pagador
                        </th>
                        <td className="p-3 text-right tabular-nums">−{formatRate(p.rate)}</td>
                        <td className="p-3 text-right tabular-nums">−{reais(p.cents)}</td>
                      </tr>
                    ))}
                    {withSingle?.parts.map((p) => (
                      <tr key={`c${p.rate}`}>
                        <th scope="row" className="p-3 text-left font-normal">
                          Desconto da cota única
                        </th>
                        <td className="p-3 text-right tabular-nums">−{formatRate(p.rate)}</td>
                        <td className="p-3 text-right tabular-nums">−{reais(p.cents)}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold">
                      <th scope="row" className="p-3 text-left">
                        Estimativa a pagar em 2027
                      </th>
                      <td />
                      <td className="p-3 text-right tabular-nums">{reais(final)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {!ref && (
                <p className="rounded-2xl border border-border bg-surface p-5 text-sm leading-relaxed">
                  <strong>Sem o valor venal de 2026, a conta acima é o imposto cheio.</strong> Se
                  ele for maior que o de 2026, em 2027 você paga só 25% do aumento. Informe o valor
                  venal do carnê de 2026 para ver a transição ano a ano.
                </p>
              )}

              {mayBeExempt && (
                <p className="rounded-2xl border border-border bg-surface p-5 text-sm leading-relaxed">
                  <strong>Pode ter direito a isenção.</strong> O valor venal informado está abaixo
                  de 40.000 UFM. Idosos, pessoas de baixa renda, viúvos(as) e pessoas com
                  deficiência podem ser isentos, se cumprirem as condições.{" "}
                  <Link
                    href="/impostos/iptu#isencoes"
                    className="font-medium text-accent-strong underline"
                  >
                    Ver quem é isento
                  </Link>
                </p>
              )}

              <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                <h3 className="font-semibold text-foreground">O que esta conta considera</h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    Alíquotas por faixa do art. 177 ({kind.article}): as novas da LC nº 16/2026 para
                    2027 e as antigas para comparar, com as faixas convertidas pela UFM de{" "}
                    {UFM.year} (R$ {UFM.value.replace(".", ",")}). A UFM de 2027 sai em janeiro e
                    pode mudar alguns reais.
                  </li>
                  <li>
                    Transição do art. 186-A: 25% do aumento em 2027, 50% em 2028, 75% em 2029 e 100%
                    em 2030. A lei atualiza o imposto antigo pela UFM; aqui ele aparece sem essa
                    correção.
                  </li>
                  <li>
                    O desconto da cota única é aplicado depois do bom pagador. Não inclui a taxa de
                    coleta de lixo, o IPTU Verde, isenções nem revisões do cadastro.
                  </li>
                </ul>
                <p>
                  Para o valor exato, emita a guia no{" "}
                  <Ext href={TAX_SERVICES.guiasIptu}>autoatendimento da Prefeitura</Ext>.{" "}
                  <Link
                    href="/impostos/iptu/o-que-muda"
                    className="font-medium text-accent-strong underline"
                  >
                    Entenda a nova planta
                  </Link>{" "}
                  ou veja o{" "}
                  <Link
                    href="/impostos/iptu/planta"
                    className="font-medium text-accent-strong underline"
                  >
                    preço do m² na sua rua
                  </Link>
                  .
                </p>
              </div>
            </>
          )}
          {published && (
            <p className="text-sm text-muted-foreground">
              Sabe a área e a zona do imóvel?{" "}
              <Link
                href="/impostos/simulador/planta"
                className="font-medium text-accent-strong underline"
              >
                Calcule pela planta de valores
              </Link>
              .
            </p>
          )}
        </section>
      </div>
      <div className="container-page pb-14">
        <TaxSources
          sources={[
            TAX_SOURCES.lc16,
            TAX_SOURCES.codigo,
            TAX_SOURCES.iptu2027,
            TAX_SOURCES.ufm2026,
          ]}
        />
      </div>
    </>
  );
}
