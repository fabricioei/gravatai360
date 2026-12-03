import { prisma } from "@g360/database";
import { publishedSummary, type SummaryKind } from "@g360/database/plain-summary";
import { formatDate } from "@g360/shared";

/**
 * Resumo em linguagem simples revisado pela equipe. Não aparece nada quando não há resumo publicado
 * ou quando o texto oficial mudou depois da revisão.
 */
export async function PlainSummary({
  kind,
  id,
  className,
}: {
  kind: SummaryKind;
  id: string;
  className?: string;
}) {
  const s = await publishedSummary(prisma, kind, id, {
    hideDemo: process.env.NODE_ENV === "production",
  }).catch(() => null);
  if (!s) return null;
  return (
    <div className={className}>
      <section
        aria-labelledby={`resumo-${id}`}
        className="space-y-2 rounded-xl border border-border bg-surface p-4"
      >
        <h2 id={`resumo-${id}`} className="text-sm font-semibold">
          Em linguagem simples
        </h2>
        <p className="whitespace-pre-line leading-relaxed">{s.text}</p>
        <p className="text-xs text-muted-foreground">
          Resumo escrito com ajuda de IA e revisado pela equipe
          {s.reviewedAt ? ` em ${formatDate(s.reviewedAt, { dateStyle: "short" })}` : ""}. Em caso
          de dúvida, vale o documento oficial.
        </p>
      </section>
    </div>
  );
}
