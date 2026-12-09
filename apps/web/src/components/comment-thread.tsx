import Link from "next/link";
import { formatDate } from "@g360/shared";
import { publicName } from "@/lib/participation";
import { CommentForm } from "./comment-form";

interface CommentRow {
  id: string;
  body: string;
  createdAt: Date;
  moderation: string;
  user: { name: string | null };
}

/** Iniciais para o marcador do autor: só o primeiro nome aparece em público. */
export function Initial({ name }: { name: string | null }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-foreground/70"
    >
      {publicName(name).charAt(0).toLocaleUpperCase("pt-BR")}
    </span>
  );
}

/** Conversa sob uma ideia ou um registro: lista com fio fino e formulário logo abaixo. */
export function CommentThread({
  targetType,
  targetId,
  comments,
  canComment,
  signedIn,
  returnTo,
}: {
  targetType: "report" | "idea" | "bill";
  targetId: string;
  comments: CommentRow[];
  canComment: boolean;
  signedIn: boolean;
  returnTo: string;
}) {
  const published = comments.filter((c) => c.moderation === "APPROVED").length;
  return (
    <section aria-labelledby="comentarios" className="space-y-5">
      <div className="flex items-baseline justify-between gap-4 border-b border-foreground/15 pb-3">
        <h2 id="comentarios" className="text-lg font-semibold">
          Comentários
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {published} {published === 1 ? "publicado" : "publicados"}
        </span>
      </div>
      {comments.length === 0 && (
        <p className="text-muted-foreground">Ninguém comentou ainda. Conte o que você acha.</p>
      )}
      <ul className="divide-y divide-border">
        {comments.map((c) => (
          <li key={c.id} className="reveal flex gap-3 py-4 first:pt-0">
            <Initial name={c.user.name} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{publicName(c.user.name)}</span> ·{" "}
                {formatDate(c.createdAt)}
                {c.moderation === "PENDING" ? " · aguardando moderação (só você vê)" : ""}
              </p>
              <p className="mt-1 whitespace-pre-line text-pretty leading-relaxed">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {canComment &&
        (signedIn ? (
          <CommentForm targetType={targetType} targetId={targetId} />
        ) : (
          <p>
            <Link
              href={`/entrar?retorno=${encodeURIComponent(returnTo)}`}
              className="font-medium underline underline-offset-4"
            >
              Entre na sua conta
            </Link>{" "}
            para apoiar ou comentar.
          </p>
        ))}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Comentários passam por revisão antes de aparecer. Mostramos só o primeiro nome.
      </p>
    </section>
  );
}
