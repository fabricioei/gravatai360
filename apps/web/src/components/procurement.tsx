import Link from "next/link";
import { Badge, Card, CardContent } from "@g360/ui";
import { ATTENTION_DISCLAIMER, formatDateTime, type AttentionFlag } from "@g360/shared";
import { Database } from "lucide-react";

/** Indicadores de atenção com o critério visível (detalhes nativos, acessíveis por teclado). */
export function AttentionFlags({
  flags,
  detailed = false,
}: {
  flags: AttentionFlag[];
  detailed?: boolean;
}) {
  if (flags.length === 0) return null;
  if (!detailed) {
    return (
      <span className="flex flex-wrap gap-1">
        {flags.map((f) => (
          <Badge key={f.key} tone="warning">
            {f.label}
          </Badge>
        ))}
      </span>
    );
  }
  return (
    <section aria-labelledby="atencao" className="space-y-2 rounded-xl border border-border p-4">
      <h2 id="atencao" className="font-semibold">
        Indicadores de atenção
      </h2>
      <ul className="space-y-2">
        {flags.map((f) => (
          <li key={f.key} className="text-sm">
            <Badge tone="warning">{f.label}</Badge>
            <span className="mt-1 block text-muted-foreground">{f.criterion}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{ATTENTION_DISCLAIMER}</p>
    </section>
  );
}

/** Nota de procedência de dado coletado automaticamente de fonte oficial. */
export function OfficialDataNote({ source, collectedAt }: { source: string; collectedAt: Date }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Database className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Dado oficial do {source}, coletado automaticamente em {formatDateTime(collectedAt)}. Pode
        haver atraso em relação à publicação na origem.{" "}
        <Link href="/metodologia" className="underline">
          Como coletamos
        </Link>
      </span>
    </p>
  );
}

/** Estado vazio de dados coletados automaticamente (ainda não houve coleta). */
export function AwaitingCollection({ what, source }: { what: string; source: string }) {
  return (
    <Card className="rounded-none border-x-0 border-y-foreground/15 bg-transparent">
      <CardContent className="max-w-2xl space-y-3 px-0 py-8">
        <h2 className="section-title">Ainda não há {what} coletados</h2>
        <p className="text-muted-foreground">
          Estes dados vêm do {source}, por coleta automática. A coleta é ligada depois de um teste
          com a fonte real. Até lá, preferimos deixar a página vazia a mostrar dados sem
          conferência.
        </p>
        <p className="text-sm">
          <Link href="/fontes" className="text-accent-strong underline">
            Ver a situação das fontes
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export function Pager({
  page,
  pages,
  href,
  noun,
}: {
  page: number;
  pages: number;
  href: (p: number) => string;
  noun: string;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={`Páginas de ${noun}`} className="flex items-center gap-3 text-sm">
      {page > 1 && <Link href={href(page - 1)}>← Anteriores</Link>}
      <span className="text-muted-foreground">
        Página {page} de {pages}
      </span>
      {page < pages && <Link href={href(page + 1)}>Próximos →</Link>}
    </nav>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
