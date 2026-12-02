import { CircleDashed, ExternalLink, Info } from "lucide-react";
import { Badge, Card, CardContent } from "@g360/ui";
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

/** Card de indicador: valor + período + fonte + atualização + metodologia. Sem dado → estado honesto. */
export function IndicatorCard({ label, data }: { label: string; data?: IndicatorView }) {
  if (!data) {
    return (
      <Card className="flex h-full flex-col">
        <CardContent className="flex flex-1 flex-col gap-3 p-5">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <div className="flex items-center gap-2 text-muted-foreground">
            <CircleDashed className="size-5" aria-hidden="true" />
            <span className="text-sm">Aguardando integração validada</span>
          </div>
          <Badge tone="neutral" className="mt-auto w-fit">
            Sem dado publicado
          </Badge>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="flex h-full flex-col">
      <CardContent className="flex flex-1 flex-col gap-2 p-5">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">
          <data value={data.value}>{formatValue(data)}</data>
        </p>
        <p className="text-xs text-muted-foreground">
          Período: {formatDate(data.periodStart, { dateStyle: "short" })} a{" "}
          {formatDate(data.periodEnd, { dateStyle: "short" })}
        </p>
        <details className="mt-auto text-xs text-muted-foreground">
          <summary className="flex cursor-pointer items-center gap-1 py-1 hover:text-foreground">
            <Info className="size-3.5" aria-hidden="true" /> Fonte e metodologia
          </summary>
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
      </CardContent>
    </Card>
  );
}
