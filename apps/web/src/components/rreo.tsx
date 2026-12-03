import { SourceLink } from "@/components/legislative";
import { OfficialDataNote } from "@/components/procurement";
import type { RreoDoc } from "@/lib/budget";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export const formatMoney = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : money.format(v);
export const formatPercent = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${pct.format(v)}%`;

/** Escolha do bimestre (GET, funciona sem JavaScript). */
export function RreoPeriodForm({
  periods,
  current,
}: {
  periods: { exercicio: number; periodo: number }[];
  current: { exercicio: number; periodo: number };
}) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2">
      <label htmlFor="periodo" className="text-sm">
        Bimestre
      </label>
      <select
        id="periodo"
        name="periodo"
        defaultValue={`${current.exercicio}-${current.periodo}`}
        className="h-11 rounded-lg border border-border bg-surface px-3 text-sm"
      >
        {periods.map((p) => (
          <option key={`${p.exercicio}-${p.periodo}`} value={`${p.exercicio}-${p.periodo}`}>
            {p.periodo}º bimestre de {p.exercicio}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="h-11 rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-muted"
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
