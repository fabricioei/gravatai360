import Link from "next/link";
import { ExternalLink, Inbox } from "lucide-react";
import { Badge } from "@g360/ui";
import { formatDate } from "@g360/shared";

export const FEED_TYPE_LABEL: Record<string, string> = {
  LAW: "Nova lei",
  BILL: "Projeto em discussão",
  VOTE: "Votação",
  PROCUREMENT: "Licitação",
  PUBLIC_WORK: "Obra",
  TAX_CHANGE: "Alteração tributária",
  RESPONSE: "Resposta de representante",
  CONSULTATION: "Consulta popular",
};

export interface FeedItemView {
  id: string;
  type: string;
  title: string;
  summary: string | null;
  url: string;
  sourceUrl: string;
  occurredAt: Date;
  topics: string[];
}

export function FeedList({ items }: { items: FeedItemView[] }) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface px-6 py-14 text-center">
        <span className="mb-1 inline-flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Inbox className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="font-medium">Nenhum acontecimento publicado ainda</p>
        <p className="max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">
          O feed exibirá leis, votações, licitações e obras assim que as primeiras integrações
          oficiais forem validadas. Nada aqui é simulado.
        </p>
      </div>
    );
  }
  return (
    <ol className="relative space-y-3 border-l border-border pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            className="absolute -left-[1.6rem] top-2 size-2.5 rounded-full bg-accent ring-4 ring-background"
            aria-hidden="true"
          />
          <article className="rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge tone="accent">{FEED_TYPE_LABEL[item.type] ?? item.type}</Badge>
              <time dateTime={item.occurredAt.toISOString()}>{formatDate(item.occurredAt)}</time>
            </div>
            <h3 className="mt-2 font-semibold leading-snug">
              <Link href={item.url} className="hover:underline">
                {item.title}
              </Link>
            </h3>
            {item.summary && <p className="mt-1 text-sm text-muted-foreground">{item.summary}</p>}
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs text-accent-strong underline"
            >
              Documento oficial <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </article>
        </li>
      ))}
    </ol>
  );
}
