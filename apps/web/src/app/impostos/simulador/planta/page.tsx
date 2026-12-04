import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardContent } from "@g360/ui";
import {
  IptuInputError,
  USE_LABEL,
  formatBRL,
  formatDay,
  simulateIptu,
  type IptuInput,
  type IptuResult,
  type IptuUse,
} from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SourceLink } from "@/components/legislative";
import { getPublishedIptuRule } from "@/lib/tax";

export const metadata: Metadata = {
  title: "Simulador de IPTU pela planta de valores",
  description:
    "Estimativa do IPTU a partir da área e da zona do imóvel, com a planta de valores publicada, cada etapa do cálculo e a base legal.",
};
export const dynamic = "force-dynamic";

type Search = Record<string, string | undefined>;
const reais = (c: bigint) => formatBRL(Number(c) / 100);
const area = (s?: string) => (s ?? "").trim().replace(/\./g, "").replace(",", ".");
const field = "h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm";

export default async function IptuSimulatorPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const published = await getPublishedIptuRule().catch(() => null);

  if (!published) {
    return (
      <>
        <PageHeader
          eyebrow="Impostos"
          title="Simulador pela planta de valores"
          description="Estimativa do IPTU a partir da área e da zona do imóvel, com a fórmula aberta e a base legal."
        />
        <div className="container-page py-8">
          <Card>
            <CardContent className="space-y-3 p-6">
              <h2 className="text-lg font-semibold">O simulador ainda não tem regras publicadas</h2>
              <p className="text-muted-foreground">
                Para calcular, precisamos da planta genérica de valores e das alíquotas vigentes em
                Gravataí, conferidas na legislação municipal e revisadas pela equipe. Não usamos
                valores aproximados nem de outras cidades.
              </p>
              <p className="text-sm">
                <Link href="/impostos/simulador" className="text-accent-strong underline">
                  Use o simulador com o valor venal do carnê
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const { rule } = published;
  const use = (sp.uso && sp.uso in USE_LABEL ? sp.uso : undefined) as IptuUse | undefined;
  let result: IptuResult | null = null;
  let error: string | null = null;
  if (use && sp.zona) {
    const input: IptuInput = {
      use,
      zone: sp.zona,
      landArea: area(sp.terreno),
      builtArea: area(sp.construida) || undefined,
      standard: sp.padrao,
      factors: Object.fromEntries(rule.factors.map((g) => [g.key, sp[`f_${g.key}`] ?? ""])),
      previousTax: sp.anterior?.trim() || undefined,
      singlePayment: sp.avista === "1",
    };
    try {
      result = simulateIptu(rule, input);
    } catch (e) {
      if (e instanceof IptuInputError) error = e.message;
      else throw e;
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Impostos"
        title="Simulador pela planta de valores"
        description={`Estimativa com as regras de ${published.fiscalYear} (${rule.legalBasis}). O valor oficial é sempre o do carnê emitido pela Prefeitura.`}
      />
      <div className="container-page grid gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form method="get" className="space-y-4" aria-describedby="sim-ajuda">
          <p id="sim-ajuda" className="text-sm text-muted-foreground">
            Os dados do imóvel estão no carnê ou no cadastro imobiliário. Nada do que você digita é
            guardado.
          </p>
          <div className="space-y-1">
            <label htmlFor="uso" className="text-sm font-medium">
              Uso do imóvel
            </label>
            <select id="uso" name="uso" defaultValue={use ?? "RESIDENTIAL"} className={field}>
              {Object.entries(USE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="zona" className="text-sm font-medium">
              Zona (planta de valores)
            </label>
            <select id="zona" name="zona" defaultValue={sp.zona ?? ""} className={field} required>
              <option value="">Escolha</option>
              {rule.zones.map((z) => (
                <option key={z.key} value={z.key}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="terreno" className="text-sm font-medium">
                Área do terreno (m²)
              </label>
              <input
                id="terreno"
                name="terreno"
                inputMode="decimal"
                defaultValue={sp.terreno ?? ""}
                className={field}
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="construida" className="text-sm font-medium">
                Área construída (m²)
              </label>
              <input
                id="construida"
                name="construida"
                inputMode="decimal"
                defaultValue={sp.construida ?? ""}
                className={field}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="padrao" className="text-sm font-medium">
              Padrão da construção
            </label>
            <select id="padrao" name="padrao" defaultValue={sp.padrao ?? ""} className={field}>
              <option value="">Sem construção / escolha</option>
              {rule.buildingStandards.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {rule.factors.map((g) => (
            <div key={g.key} className="space-y-1">
              <label htmlFor={`f_${g.key}`} className="text-sm font-medium">
                {g.label}
              </label>
              <select
                id={`f_${g.key}`}
                name={`f_${g.key}`}
                defaultValue={sp[`f_${g.key}`] ?? ""}
                className={field}
              >
                <option value="">Não sei</option>
                {g.options.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="space-y-1">
            <label htmlFor="anterior" className="text-sm font-medium">
              IPTU do ano anterior (opcional, R$)
            </label>
            <input
              id="anterior"
              name="anterior"
              inputMode="decimal"
              defaultValue={sp.anterior ?? ""}
              className={field}
            />
          </div>
          {rule.singlePaymentDiscount && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="avista"
                value="1"
                defaultChecked={sp.avista === "1"}
                className="size-4"
              />
              Pagamento à vista
            </label>
          )}
          <button
            type="submit"
            className="h-11 rounded-xl bg-foreground px-5 text-sm font-medium text-background"
          >
            Calcular
          </button>
        </form>

        <section aria-labelledby="resultado" aria-live="polite" className="space-y-4">
          <h2 id="resultado" className="section-title">
            Resultado
          </h2>
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          {!result && !error && (
            <p className="text-muted-foreground">Preencha os dados e clique em Calcular.</p>
          )}
          {result && (
            <Card>
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning">Estimativa</Badge>
                  <span className="text-sm text-muted-foreground">
                    Não substitui o carnê oficial
                  </span>
                </div>
                <p className="text-3xl font-semibold tabular-nums">{reais(result.final)}</p>
                {result.previous !== null && result.difference !== null && (
                  <p className="text-sm">
                    Ano anterior: {reais(result.previous)} · diferença{" "}
                    <strong>
                      {result.difference >= 0n ? "+" : ""}
                      {reais(result.difference)}
                    </strong>
                    {result.previous > 0n &&
                      ` (${result.difference >= 0n ? "+" : ""}${((Number(result.difference) / Number(result.previous)) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`}
                  </p>
                )}
                <ol className="space-y-2 text-sm">
                  {result.steps.map((s) => (
                    <li key={s.label} className="rounded-lg bg-muted/50 p-2">
                      <span className="font-medium">{s.label}: </span>
                      <span className="tabular-nums">{reais(s.value)}</span>
                      <span className="block text-xs break-words text-muted-foreground">
                        {s.formula}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="text-sm">Alíquota: {result.rateDescription}.</p>
                {result.warnings.length > 0 && (
                  <ul className="list-disc pl-5 text-sm text-warning">
                    {result.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
          <div className="space-y-2 text-sm text-muted-foreground">
            <h3 className="font-medium text-foreground">Premissas e limitações</h3>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Regras de {published.fiscalYear}, vigentes desde{" "}
                {formatDay(new Date(`${rule.effectiveFrom}T00:00:00Z`))}.
              </li>
              <li>
                Não considera isenções, imunidades, revisões individuais do cadastro nem
                parcelamento.
              </li>
              {rule.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <SourceLink href={rule.legalBasisUrl} label={`Base legal: ${rule.legalBasis}`} />
          </div>
        </section>
      </div>
    </>
  );
}
