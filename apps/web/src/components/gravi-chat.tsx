"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { Button, Label } from "@g360/ui";
import { askGraviAction, type GraviState } from "@/app/ia/actions";

export function GraviChat({ defaultQuestion = "" }: { defaultQuestion?: string }) {
  const [state, action, pending] = useActionState<GraviState, FormData>(askGraviAction, {});
  const o = state.outcome;
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-2">
        <Label htmlFor="pergunta">Sua pergunta</Label>
        <textarea
          id="pergunta"
          name="pergunta"
          rows={3}
          required
          maxLength={500}
          defaultValue={state.question ?? defaultQuestion}
          aria-describedby="pergunta-dica"
          className="w-full rounded-xl border border-border bg-surface p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p id="pergunta-dica" className="text-sm text-muted-foreground">
          Ex.: “Quais contratos de merenda escolar estão vigentes?” Não escreva dados pessoais.
        </p>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles aria-hidden="true" />
          )}
          {pending ? "Consultando os dados…" : "Perguntar ao Gravi"}
        </Button>
      </form>

      <div aria-live="polite">
        {o && "message" in o && (
          <p role="status" className="rounded-xl border border-border bg-surface p-4">
            {o.message}
          </p>
        )}
        {o && !("message" in o) && (
          <section
            aria-labelledby="resposta"
            className="space-y-4 rounded-2xl border border-border bg-surface p-5"
          >
            <h2 id="resposta" className="text-lg font-semibold">
              Resposta
            </h2>
            {o.status === "answered" || o.status === "insufficient" ? (
              <>
                <p className="whitespace-pre-line">{o.answer}</p>
                {o.period && (
                  <p className="text-sm text-muted-foreground">Período dos dados: {o.period}</p>
                )}
                {o.sources.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold">Fontes</h3>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
                      {o.sources.map((s) => (
                        <li key={s}>
                          {s.startsWith("/") ? (
                            <Link href={s} className="underline">
                              {o.titles[s] ?? s}
                            </Link>
                          ) : (
                            <a
                              href={s}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="underline"
                            >
                              {o.titles[s] ?? s}
                            </a>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {o.status === "answered" ? (
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Conferido automaticamente: cada fonte e cada valor citado vieram dos dados do
                    site. Mesmo assim, confira na fonte antes de usar.
                  </p>
                ) : (
                  <p className="text-sm">
                    Tente outras palavras ou procure na{" "}
                    <Link href="/busca" className="underline">
                      busca
                    </Link>
                    .
                  </p>
                )}
              </>
            ) : o.status === "refused" ? (
              <p>O Gravi não pode responder a esta pergunta. Tente reformular ou use a busca.</p>
            ) : (
              <p>
                Não consegui conferir a resposta com os dados do site, então preferi não mostrar.
                Tente a{" "}
                <Link
                  href={`/busca?q=${encodeURIComponent(state.question ?? "")}`}
                  className="underline"
                >
                  busca
                </Link>
                , que mostra os registros diretamente.
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
