import { SourceLink } from "@/components/legislative";
import { OfficialDataNote } from "@/components/procurement";
import { pivotRreo } from "@g360/shared";
import type { RgfDoc, RreoDoc } from "@/lib/budget";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatMoney = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : money.format(v);
export const formatPercent = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${pct.format(v)}%`;

/** Escolha do bimestre (GET, funciona sem JavaScript). */
export function RreoPeriodForm({
  periods,
  current,
  unit = "bimestre",
}: {
  periods: { exercicio: number; periodo: number }[];
  current: { exercicio: number; periodo: number };
  unit?: "bimestre" | "quadrimestre" | "semestre";
}) {
  const label = unit[0]!.toUpperCase() + unit.slice(1);
  return (
    <form
      method="get"
      className="panel inline-flex max-w-full flex-wrap items-center gap-2 p-3 pl-5"
    >
      <label htmlFor="periodo" className="text-sm">
        {label}
      </label>
      <select
        id="periodo"
        name="periodo"
        defaultValue={`${current.exercicio}-${current.periodo}`}
        className="h-11 min-w-0 max-w-full rounded-full border border-border bg-surface px-4 text-sm"
      >
        {periods.map((p) => (
          <option key={`${p.exercicio}-${p.periodo}`} value={`${p.exercicio}-${p.periodo}`}>
            {p.periodo}º {unit} de {p.exercicio}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85"
      >
        Ver
      </button>
    </form>
  );
}

/** Rodapé com a fonte, a data da coleta e retificações. */
export function RreoSource({ doc, anexoCode }: { doc: RreoDoc; anexoCode: "01" | "02" }) {
  return (
    <div className="space-y-2">
      <SourceLink href={doc.url} label="Consulta original no SICONFI" />
      <OfficialDataNote source="SICONFI (Tesouro Nacional)" collectedAt={doc.collectedAt} />
      <p className="text-xs text-muted-foreground">
        Relatório completo, linha a linha e em CSV:{" "}
        <a
          className="underline"
          href={`/transparencia/execucao-orcamentaria?anexo=${anexoCode}&periodo=${doc.exercicio}-${doc.periodo}`}
        >
          {doc.anexo}, {doc.periodo}º bimestre de {doc.exercicio}
        </a>
        .
        {doc.version > 1 &&
          ` Retificado na origem ${doc.version - 1} vez(es) desde a primeira coleta; guardamos todas as versões.`}
      </p>
    </div>
  );
}

/** Fonte de um anexo do RGF e o anexo inteiro, com todas as colunas, para conferência. */
export function RgfSource({ doc, unit }: { doc: RgfDoc; unit: "quadrimestre" | "semestre" }) {
  const table = pivotRreo(doc.rows);
  return (
    <div className="space-y-3">
      <details className="border-y border-border">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
          Ver o {doc.anexo} completo, com todas as colunas publicadas
        </summary>
        <div
          className="max-h-[70vh] overflow-auto border-t border-border"
          role="region"
          aria-label={`${doc.anexo} completo com rolagem`}
          tabIndex={0}
        >
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">
              {doc.anexo} do RGF de Gravataí, {doc.periodo}º {unit} de {doc.exercicio}
            </caption>
            <thead className="data-head sticky top-0 bg-background">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Conta
                </th>
                {table.columns.map((c) => (
                  <th key={c} scope="col" className="px-3 py-2 text-right font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={`${r.codConta}${r.conta}${i}`} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-normal">
                    {r.conta}
                  </th>
                  {r.values.map((v, j) => (
                    <td key={j} className="px-3 py-2 text-right tabular-nums">
                      {v === null ? "" : plain.format(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <SourceLink href={doc.url} label="Consulta original no SICONFI" />
      <OfficialDataNote source="SICONFI (Tesouro Nacional)" collectedAt={doc.collectedAt} />
      {doc.version > 1 && (
        <p className="text-xs text-muted-foreground">
          Retificado na origem {doc.version - 1} vez(es) desde a primeira coleta; guardamos todas as
          versões.
        </p>
      )}
    </div>
  );
}
