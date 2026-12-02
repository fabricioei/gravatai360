import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@g360/ui";
import { formatDate } from "@g360/shared";
import { prisma } from "@g360/database";
import { PageHeader } from "@/components/page-header";
import { markAllNotificationsRead } from "@/app/participacao/actions";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = { title: "Meus avisos", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const viewer = await requireUser("/notificacoes");
  const rows = await prisma.notification.findMany({
    where: { userId: viewer.user.id, channel: "IN_APP" },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <>
      <PageHeader
        eyebrow="Notificações"
        title="Meus avisos"
        description="Avisos sobre as suas perguntas e ideias. Por enquanto os avisos ficam só aqui no site; e-mail e outros canais dependem de configuração do servidor."
      />
      <div className="container-page max-w-3xl space-y-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {unread === 0
              ? "Nenhum aviso novo."
              : `${unread} ${unread === 1 ? "aviso novo" : "avisos novos"}.`}
          </p>
          {unread > 0 && (
            <form action={markAllNotificationsRead}>
              <Button type="submit" size="sm" variant="outline">
                Marcar todos como lidos
              </Button>
            </form>
          )}
        </div>
        {rows.length === 0 && (
          <p className="text-muted-foreground">
            Você ainda não recebeu avisos. Eles aparecem quando uma pergunta ou ideia sua muda de
            etapa.
          </p>
        )}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {rows.map((n) => (
            <li key={n.id} className="space-y-1 p-4">
              <p className="flex items-center gap-2 font-medium">
                {!n.readAt && (
                  <span className="inline-block size-2 rounded-full bg-accent" aria-hidden="true" />
                )}
                {!n.readAt && <span className="sr-only">Novo: </span>}
                {n.url ? (
                  <Link href={n.url} className="underline-offset-2 hover:underline">
                    {n.title}
                  </Link>
                ) : (
                  n.title
                )}
              </p>
              <p className="text-sm">{n.body}</p>
              <p className="text-xs text-muted-foreground">{formatDate(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
