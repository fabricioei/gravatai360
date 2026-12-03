import { Badge, Button } from "@g360/ui";
import { EDITORIAL_STATUS, type EditorialStatus } from "@g360/shared";

const TONE: Partial<Record<EditorialStatus, "success" | "warning" | "neutral" | "info">> = {
  PUBLISHED: "success",
  AWAITING_REVIEW: "warning",
  ARCHIVED: "neutral",
  VALIDATED: "info",
};

export function StatusBadge({ status }: { status: EditorialStatus }) {
  return <Badge tone={TONE[status] ?? "neutral"}>{EDITORIAL_STATUS[status]}</Badge>;
}

/** Botões de transição editorial (publicar, devolver para revisão, arquivar). */
export function StatusActions({
  id,
  status,
  action,
  label,
  extra,
}: {
  id: string;
  status: EditorialStatus;
  action: (fd: FormData) => Promise<void>;
  label: string;
  /** Campos ocultos adicionais enviados com a ação. */
  extra?: Record<string, string>;
}) {
  const targets: {
    to: "PUBLISHED" | "AWAITING_REVIEW" | "ARCHIVED";
    text: string;
    variant: "primary" | "outline" | "ghost";
  }[] = [];
  if (status !== "PUBLISHED")
    targets.push({ to: "PUBLISHED", text: "Publicar", variant: "primary" });
  if (status === "PUBLISHED" || status === "ARCHIVED")
    targets.push({ to: "AWAITING_REVIEW", text: "Devolver para revisão", variant: "outline" });
  if (status !== "ARCHIVED") targets.push({ to: "ARCHIVED", text: "Arquivar", variant: "ghost" });
  return (
    <div className="flex flex-wrap gap-2">
      {targets.map((t) => (
        <form key={t.to} action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={t.to} />
          {Object.entries(extra ?? {}).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <Button type="submit" size="sm" variant={t.variant}>
            {t.text}
            <span className="sr-only"> {label}</span>
          </Button>
        </form>
      ))}
    </div>
  );
}

export const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "AWAITING_REVIEW", label: "Aguardando revisão" },
  { value: "PUBLISHED", label: "Publicados" },
  { value: "ARCHIVED", label: "Arquivados" },
];
