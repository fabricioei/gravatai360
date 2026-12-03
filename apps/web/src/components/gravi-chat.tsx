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
    <div className="space-y-10">
      <form action={action} className="space-y-3">
        <Label htmlFor="pergunta">Sua pergunta</Label>
        <textarea
          id="pergunta"
          name="pergunta"
          rows={3}
          required
          maxLength={500}
          defaultValue={state.question ?? defaultQuestion}
          aria-describedby="pergunta-dica"
          className="w-full resize-y rounded-xl border border-border bg-surface p-4 text-lg leading-snug tracking-[-0.01em] transition-[border-color] duration-200 placeholder:text-muted-foreground focus-visible:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xl"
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
          <p role="status" className="enter border-y border-foreground/15 py-6">
            {o.message}
          </p>
        )}
        {o && !("message" in o) && (
          <section
            aria-labelledby="resposta"
            className="enter space-y-5 border-t border-foreground/15 pt-5"
          >
            <h2 id="resposta" className="label-mono text-muted-foreground">
              Resposta
            </h2>
            {o.status === "answered" || o.status === "insufficient" ? (
              <>
                <p className="max-w-[65ch] whitespace-pre-line text-lg leading-relaxed">
                  {o.answer}
                </p>
                {o.period && (
                  <p className="label-mono text-muted-foreground">Período dos dados: {o.period}</p>
                )}
                {o.sources.length > 0 && (
                  <div>
                    <h3 className="label-mono text-muted-foreground">Fontes</h3>
                    <ol className="mt-3 list-decimal divide-y divide-border border-y border-border pl-0 text-sm [&>li]:ml-6 [&>li]:py-2.5 marker:font-mono marker:text-muted-foreground">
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
                  <p className="flex max-w-[65ch] items-start gap-2 text-sm text-muted-foreground">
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
