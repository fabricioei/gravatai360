import { CircleDashed, ExternalLink } from "lucide-react";
import { formatBRL, formatDate, formatDateTime } from "@g360/shared";

export interface IndicatorView {
  key: string;
  label: string;
  value: string; // Decimal serializado
  unit: string;
  periodStart: Date;
  periodEnd: Date;
  sourceUrl: string;
  methodology: string;
  collectedAt: Date;
}

function formatValue(v: IndicatorView) {
  if (v.unit === "BRL") return formatBRL(v.value, true);
  return `${Number(v.value).toLocaleString("pt-BR")} ${v.unit}`;
}

/**
 * Célula de indicador (usada dentro de um painel com divisórias finas):
 * valor + período + fonte + atualização + metodologia. Sem dado → estado honesto.
 */
export function IndicatorCard({ label, data }: { label: string; data?: IndicatorView }) {
  if (!data) {
    return (
      <div className="flex h-full flex-col gap-2 bg-surface p-4 sm:gap-3 sm:p-6">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="my-2 block h-0.5 w-6 sm:my-3 rounded-full bg-border" aria-hidden="true" />
        <p className="mt-auto flex items-start gap-1.5 text-xs leading-snug text-muted-foreground">
          <CircleDashed className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>Aguardando integração validada</span>
        </p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col gap-2 bg-surface p-4 sm:p-6">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="text-[1.75rem] font-semibold leading-tight tabular-nums tracking-[-0.02em]">
        <data value={data.value}>{formatValue(data)}</data>
      </p>
      <p className="text-xs text-muted-foreground">
        {formatDate(data.periodStart, { dateStyle: "short" })} a{" "}
        {formatDate(data.periodEnd, { dateStyle: "short" })}
      </p>
      <details className="mt-auto text-xs text-muted-foreground">
        <summary className="cursor-pointer py-1 hover:text-foreground">Fonte e metodologia</summary>
        <p className="mt-1">{data.methodology}</p>
        <p className="mt-1">Atualizado em {formatDateTime(data.collectedAt)}</p>
        <a
          href={data.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center gap-1 text-accent-strong underline"
        >
          Fonte oficial <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </details>
    </div>
  );
}
