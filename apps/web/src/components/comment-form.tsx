"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Label } from "@g360/ui";
import { HONEYPOT_FIELD } from "@g360/shared";
import { createComment, type CommentFormState } from "@/app/participacao/comment-actions";

/** Campo-isca contra robôs: fora da tela, fora do Tab e escondido de leitores de tela. */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        Deixe este campo em branco
        <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

export const textareaClass =
  "w-full rounded-xl border border-border bg-surface p-3 text-base leading-relaxed transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/70 focus-visible:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Comentário num registro do bairro ou numa ideia. Funciona sem JavaScript. */
export function CommentForm({
  targetType,
  targetId,
}: {
  targetType: "report" | "idea" | "bill";
  targetId: string;
}) {
  const [state, action, pending] = useActionState<CommentFormState, FormData>(createComment, {
    ok: false,
  });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="relative space-y-2">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <Honeypot />
      <Label htmlFor="comentario">Seu comentário</Label>
      <textarea
        id="comentario"
        name="body"
        rows={3}
        required
        minLength={3}
        maxLength={1000}
        defaultValue={state.ok ? "" : state.body}
        key={state.ok ? "ok" : (state.body ?? "")}
        placeholder="Escreva com respeito. Não coloque telefone, CPF ou endereço de ninguém."
        className={textareaClass}
      />
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`enter-fade text-sm ${state.ok ? "text-success" : "text-danger"}`}
        >
          {state.message}
        </p>
      )}
      <Button type="submit" size="sm" disabled={pending} className="press">
        {pending ? "Enviando…" : "Comentar"}
      </Button>
    </form>
  );
}
