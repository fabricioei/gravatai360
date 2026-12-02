import { HandHeart } from "lucide-react";
import { Badge, Button } from "@g360/ui";
import { MODERATION_LABEL } from "@g360/shared";

/** Botão de apoio (um por pessoa); funciona sem JavaScript (formulário). */
export function SupportButton({
  action,
  id,
  supported,
  count,
  returnTo,
  label,
  disabled,
}: {
  action: (fd: FormData) => Promise<void>;
  id: string;
  supported: boolean;
  count: number;
  returnTo: string;
  label: string;
  disabled?: boolean;
}) {
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <Button
        type="submit"
        size="sm"
        variant={supported ? "outline" : "primary"}
        aria-pressed={supported}
        disabled={disabled}
      >
        <HandHeart aria-hidden="true" />
        {supported ? "Retirar apoio" : "Apoiar"}
        <span className="sr-only"> {label}</span>
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">
        {count} {count === 1 ? "apoio" : "apoios"}
      </span>
    </form>
  );
}

export function ModerationNotice({ status }: { status: keyof typeof MODERATION_LABEL }) {
  if (status === "APPROVED") return null;
  return (
    <div role="status" className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
      <Badge tone="warning">{MODERATION_LABEL[status]}</Badge>{" "}
      {status === "PENDING" &&
        "Só você e a moderação veem esta página por enquanto. Ela aparece no site depois de aprovada."}
      {status === "REJECTED" && "Não foi aprovada na moderação e não aparece no site."}
    </div>
  );
}
