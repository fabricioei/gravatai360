import { prisma } from "@g360/database";
import { Badge } from "@g360/ui";
import { formatDateTime } from "@g360/shared";
import { requirePermission } from "@/lib/authz";

export const metadata = { title: "Correções" };

export default async function CorrectionsAdmin() {
  await requirePermission("corrections.review", "/admin/correcoes");
  const items = await prisma.correctionRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Pedidos de correção</h1>
      {items.length === 0 && <p className="text-muted-foreground">Nenhum pedido recebido.</p>}
      <ul className="space-y-3">
        {items.map((c) => (
          <li key={c.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge tone={c.status === "PENDING" ? "warning" : "neutral"}>{c.status}</Badge>
              <time dateTime={c.createdAt.toISOString()}>{formatDateTime(c.createdAt)}</time>
            </div>
            <p className="mt-2 font-medium">{c.targetUrl}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{c.description}</p>
            {c.evidenceUrl && (
              <a
                href={c.evidenceUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="mt-1 inline-block text-sm text-accent-strong underline"
              >
                Evidência
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
