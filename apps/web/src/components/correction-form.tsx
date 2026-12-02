"use client";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Input, Label } from "@g360/ui";
import { submitCorrection, type CorrectionState } from "@/app/correcoes/actions";

export function CorrectionForm() {
  const [state, action, pending] = useActionState<CorrectionState, FormData>(
    submitCorrection,
    null,
  );
  return (
    <form action={action} className="max-w-2xl space-y-4">
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-success"
              : "rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
          }
        >
          {state.message}
        </p>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="targetUrl">Página ou informação com erro</Label>
        <Input
          id="targetUrl"
          name="targetUrl"
          required
          maxLength={500}
          placeholder="Ex.: endereço da página ou nome do registro"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="description">O que está incorreto?</Label>
        <textarea
          id="description"
          name="description"
          required
          minLength={20}
          maxLength={4000}
          rows={6}
          className="w-full rounded-xl border border-border bg-surface p-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="evidenceUrl">Link para documento oficial (opcional)</Label>
        <Input id="evidenceUrl" name="evidenceUrl" type="url" maxLength={500} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="email">E-mail para retorno (opcional)</Label>
        <Input id="email" name="email" type="email" autoComplete="email" />
      </div>
      <div aria-hidden="true" className="hidden">
        <label>
          Não preencha <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Enviar pedido de
        correção
      </Button>
    </form>
  );
}
