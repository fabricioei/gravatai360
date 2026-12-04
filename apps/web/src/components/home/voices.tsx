import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDate, opinionTopicLabel } from "@g360/shared";
import { Initial } from "@/components/comment-thread";
import { publicName } from "@/lib/participation";

interface Row {
  id: string;
  targetId: string;
  body: string;
  createdAt: Date;
  user: { name: string | null };
}

/** Três opiniões recentes do mural, como citações; sem opiniões, um convite simples. */
export function VoicesPreview({ rows, total }: { rows: Row[]; total: number }) {
  if (rows.length === 0)
    return (
      <div className="max-w-xl border-l-2 border-accent pl-5">
        <p className="text-2xl font-medium tracking-[-0.02em] text-balance">
          O mural ainda está em branco. A primeira opinião pode ser a sua.
        </p>
        <Link
          href="/participacao#opinar"
          className="press group mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-6 font-medium text-background"
        >
          Escrever agora
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
        </Link>
      </div>
    );
  return (
    <div>
      <ul className="divide-y divide-border border-y border-border">
        {rows.map((o) => (
          <li key={o.id} className="reveal py-6">
            <p className="label-mono text-accent-strong">{opinionTopicLabel(o.targetId)}</p>
            <blockquote className="mt-3 line-clamp-4 text-pretty text-xl leading-relaxed tracking-[-0.01em]">
              “{o.body}”
            </blockquote>
            <p className="mt-4 flex items-center gap-2.5 text-sm text-muted-foreground">
              <Initial name={o.user.name} />
              <span>
                <span className="font-medium text-foreground">{publicName(o.user.name)}</span> ·{" "}
                {formatDate(o.createdAt)}
              </span>
            </p>
          </li>
        ))}
      </ul>
      <Link
        href="/participacao#mural"
        className="group mt-6 inline-flex min-h-11 items-center gap-2 font-medium underline decoration-foreground/25 underline-offset-[6px] hover:decoration-accent-strong"
      >
        Ler {total === 1 ? "a opinião" : `as ${total} opiniões`} do mural
        <ArrowRight
          className="size-4 transition-transform duration-200 group-hover:translate-x-1"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
}
