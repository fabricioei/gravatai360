"use client";
import { useActionState } from "react";
import { Button, Input, Label } from "@g360/ui";
import { createConsultation, type ConsultationFormState } from "@/app/admin/moderacao-actions";

export function ConsultationForm() {
  const [state, action, pending] = useActionState<ConsultationFormState, FormData>(
    createConsultation,
    { ok: false },
  );
  return (
    <form action={action} className="max-w-2xl space-y-4">
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "text-sm text-success" : "text-sm text-danger"}
        >
          {state.message}
        </p>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="c-title">Título</Label>
        <Input id="c-title" name="title" required minLength={10} maxLength={160} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="c-desc">Descrição (o que está em discussão, com fontes)</Label>
        <textarea
          id="c-desc"
          name="description"
          rows={6}
          required
          minLength={30}
          maxLength={5000}
          className="w-full rounded-xl border border-border bg-surface p-3 text-base"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="c-open">Abre em (horário de Brasília)</Label>
          <Input id="c-open" name="opensAt" type="datetime-local" required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="c-close">Encerra em (horário de Brasília)</Label>
          <Input id="c-close" name="closesAt" type="datetime-local" required />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="c-proj">Projeto relacionado (identificador, opcional)</Label>
        <Input id="c-proj" name="projectId" maxLength={64} />
      </div>
      <Button type="submit" disabled={pending}>
        Criar consulta
      </Button>
    </form>
  );
}
