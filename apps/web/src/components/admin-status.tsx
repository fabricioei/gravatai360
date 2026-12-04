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
  blockPublish,
}: {
  id: string;
  status: EditorialStatus;
  action: (fd: FormData) => Promise<void>;
  label: string;
  /** Campos ocultos adicionais enviados com a ação. */
  extra?: Record<string, string>;
  /** Motivo para não oferecer "Publicar" (o item ainda não pode ir ao ar). */
  blockPublish?: string;
}) {
  const targets: {
    to: "PUBLISHED" | "AWAITING_REVIEW" | "ARCHIVED";
    text: string;
    variant: "primary" | "outline" | "ghost";
  }[] = [];
  if (status !== "PUBLISHED" && !blockPublish)
    targets.push({ to: "PUBLISHED", text: "Publicar", variant: "primary" });
  if (status === "PUBLISHED" || status === "ARCHIVED")
    targets.push({ to: "AWAITING_REVIEW", text: "Devolver para revisão", variant: "outline" });
  if (status !== "ARCHIVED") targets.push({ to: "ARCHIVED", text: "Arquivar", variant: "ghost" });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "PUBLISHED" && blockPublish && (
        <p className="text-sm text-muted-foreground">{blockPublish}</p>
      )}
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

/**
 * Publicação em lote com confirmação explícita (funciona sem JavaScript): o botão só envia com a
 * caixa marcada, e a ação no servidor confere de novo.
 */
export function BulkPublish({
  count,
  noun,
  action,
  note,
  extra,
}: {
  count: number;
  /** Ex.: "matérias", "representantes". */
  noun: string;
  action: (fd: FormData) => Promise<void>;
  note?: string;
  extra?: Record<string, string>;
}) {
  if (count === 0) return null;
  return (
    <details className="rounded-xl border border-border p-4 text-sm">
      <summary className="cursor-pointer font-medium">
        Publicar em lote: {count} {noun} aguardando revisão
      </summary>
      <form action={action} className="mt-3 space-y-3">
        {Object.entries(extra ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <p className="text-muted-foreground">
          Tudo o que for publicado aparece no site na hora. Cada item fica registrado na auditoria e
          pode ser devolvido para revisão depois. {note}
        </p>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="confirm" required className="mt-1" />
          <span>
            Conferi as fontes e quero publicar {count} {noun}.
          </span>
        </label>
        <Button type="submit" size="sm">
          Publicar {count} {noun}
        </Button>
      </form>
    </details>
  );
}

/** Aviso do resultado de uma publicação em lote. */
export function BulkResult({ published, skipped }: { published: number; skipped?: number }) {
  return (
    <p role="status" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm">
      {published === 0
        ? "Nenhum item foi publicado."
        : `Publicação em lote concluída: ${published} ${published === 1 ? "item publicado" : "itens publicados"}.`}
      {skipped
        ? ` ${skipped} sem mandato com fonte ${skipped === 1 ? "ficou" : "ficaram"} de fora.`
        : ""}
    </p>
  );
}

export const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "AWAITING_REVIEW", label: "Aguardando revisão" },
  { value: "PUBLISHED", label: "Publicados" },
  { value: "ARCHIVED", label: "Arquivados" },
];
