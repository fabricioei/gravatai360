"use client";
import { useActionState, useState } from "react";
import { Send } from "lucide-react";
import { Button, Label } from "@g360/ui";
import { OPINION_TOPICS } from "@g360/shared";
import { createOpinion, type CommentFormState } from "@/app/participacao/comment-actions";
import { Honeypot, textareaClass } from "./comment-form";

const MAX = 1000;

/** Formulário do mural. Funciona sem JavaScript; com ele, mostra a contagem de letras. */
export function OpinionForm({ defaultTopic }: { defaultTopic?: string }) {
  const [state, action, pending] = useActionState<CommentFormState, FormData>(createOpinion, {
    ok: false,
  });
  // A contagem vale para o envio atual; um novo resultado do servidor recomeça do zero.
  const [counter, setCounter] = useState<{ of: CommentFormState; n: number }>({
    of: state,
    n: 0,
  });
  const length = counter.of === state ? counter.n : state.ok ? 0 : (state.body?.length ?? 0);
  const topic = state.ok ? defaultTopic : (state.topic ?? defaultTopic);
  return (
    <form action={action} className="relative space-y-6">
      <Honeypot />
      <fieldset className="space-y-3">
        <legend className="font-medium">1. Sobre o que você quer falar?</legend>
        <div className="flex flex-wrap gap-2" key={topic ?? "nenhum"}>
          {OPINION_TOPICS.map((t) => (
            <label key={t.slug} className="press cursor-pointer">
              <input
                type="radio"
                name="topic"
                value={t.slug}
                required
                defaultChecked={topic === t.slug}
                className="peer sr-only"
              />
              <span className="inline-flex min-h-10 items-center rounded-full border border-border bg-surface px-4 text-sm transition-[background-color,border-color,color] duration-200 hover:border-foreground/40 peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                {t.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="opiniao" className="text-base font-medium">
          2. O que você acha?
        </Label>
        <p id="opiniao-dica" className="text-sm text-muted-foreground">
          O que está bom, o que precisa melhorar, o que você sugere. Sem telefone, CPF ou nome de
          outras pessoas.
        </p>
        <textarea
          id="opiniao"
          name="body"
          rows={5}
          required
          minLength={10}
          maxLength={MAX}
          aria-describedby="opiniao-dica opiniao-contagem"
          defaultValue={state.ok ? "" : state.body}
          key={state.ok ? "ok" : (state.body ?? "")}
          onChange={(e) => setCounter({ of: state, n: e.currentTarget.value.length })}
          className={textareaClass}
        />
        <p id="opiniao-contagem" className="label-mono text-right text-muted-foreground">
          {length > 0 ? `${length} de ${MAX} letras` : `Até ${MAX} letras`}
        </p>
      </div>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`enter-fade rounded-xl border p-3 text-sm ${
            state.ok
              ? "border-success/30 bg-success/10 text-success"
              : "border-danger/30 bg-danger/10 text-danger"
          }`}
        >
          {state.message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="press">
        <Send aria-hidden="true" />
        {pending ? "Enviando…" : "Enviar minha opinião"}
      </Button>
    </form>
  );
}
