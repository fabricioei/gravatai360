"use client";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button, Input, Label } from "@g360/ui";
import { IDEA_CATEGORIES } from "@g360/shared";
import { createIdea, createQuestion, type FormState } from "@/app/participacao/actions";

const area =
  "w-full rounded-xl border border-border bg-surface p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-danger";
const select =
  "h-11 w-full rounded-xl border border-border bg-surface px-3 text-base aria-[invalid=true]:border-danger";

function Field({
  name,
  label,
  hint,
  error,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {hint && (
        <p id={`${name}-dica`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${name}-erro`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(name: string, hint?: string, error?: string) {
  return (
    [hint ? `${name}-dica` : "", error ? `${name}-erro` : ""].filter(Boolean).join(" ") || undefined
  );
}

function Summary({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
    >
      {state.message}
    </p>
  );
}

const PRIVACY =
  "Não escreva dados pessoais seus ou de outras pessoas (CPF, telefone, endereço). Tudo passa por moderação antes de aparecer no site.";

export function IdeaForm() {
  const [state, action, pending] = useActionState(createIdea, { ok: false });
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};
  const textArea = (name: string, label: string, rows: number, hint?: string, required = true) => (
    <Field name={name} label={label} hint={hint} error={e[name]}>
      <textarea
        id={name}
        name={name}
        rows={rows}
        required={required}
        defaultValue={v[name]}
        className={area}
        aria-invalid={Boolean(e[name])}
        aria-describedby={describedBy(name, hint, e[name])}
      />
    </Field>
  );
  return (
    <form action={action} className="max-w-2xl space-y-5" noValidate>
      <Summary state={state} />
      <p className="text-sm text-muted-foreground">{PRIVACY}</p>
      <Field name="title" label="Título da ideia" error={e.title}>
        <Input
          id="title"
          name="title"
          defaultValue={v.title}
          required
          maxLength={120}
          aria-invalid={Boolean(e.title)}
          aria-describedby={describedBy("title", undefined, e.title)}
        />
      </Field>
      <Field name="category" label="Categoria" error={e.category}>
        <select
          id="category"
          name="category"
          required
          className={select}
          defaultValue={v.category ?? ""}
          aria-invalid={Boolean(e.category)}
        >
          <option value="" disabled>
            Escolha
          </option>
          {IDEA_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      {textArea("problem", "Qual é o problema?", 4, "Descreva o que acontece hoje e onde.")}
      {textArea("proposal", "O que você propõe?", 5, "Seja concreto: o que fazer, onde e como.")}
      {textArea("justification", "Por que isso é importante? (opcional)", 3, undefined, false)}
      {textArea("beneficiaries", "Quem se beneficia? (opcional)", 2, undefined, false)}
      {textArea("estimatedCosts", "Tem ideia de custo? (opcional)", 2, undefined, false)}
      {textArea(
        "competence",
        "De quem é a responsabilidade? (opcional)",
        2,
        "Prefeitura, Câmara, Estado…",
        false,
      )}
      {textArea(
        "references",
        "Referências (opcional)",
        2,
        "Links de exemplos ou documentos.",
        false,
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Enviar para moderação
      </Button>
    </form>
  );
}

export function QuestionForm({
  representatives,
  defaultRepresentative,
}: {
  representatives: { id: string; label: string }[];
  defaultRepresentative?: string;
}) {
  const [state, action, pending] = useActionState(createQuestion, { ok: false });
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <Summary state={state} />
      <p className="text-sm text-muted-foreground">{PRIVACY}</p>
      <Field name="representativeId" label="Para quem é a pergunta?" error={e.representativeId}>
        <select
          id="representativeId"
          name="representativeId"
          required
          className={select}
          defaultValue={v.representativeId ?? defaultRepresentative ?? ""}
          aria-invalid={Boolean(e.representativeId)}
        >
          <option value="" disabled>
            Escolha
          </option>
          {representatives.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </Field>
      <Field name="subject" label="Assunto" error={e.subject}>
        <Input
          id="subject"
          name="subject"
          defaultValue={v.subject}
          required
          maxLength={120}
          aria-invalid={Boolean(e.subject)}
          aria-describedby={describedBy("subject", undefined, e.subject)}
        />
      </Field>
      <Field name="body" label="Sua pergunta" error={e.body}>
        <textarea
          id="body"
          name="body"
          rows={6}
          defaultValue={v.body}
          required
          className={area}
          aria-invalid={Boolean(e.body)}
          aria-describedby={describedBy("body", undefined, e.body)}
        />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Quem pode ver</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="visibility"
            value="PUBLIC"
            defaultChecked={v.visibility !== "PRIVATE"}
            className="size-4"
          />
          Pública: aparece no site (só com seu primeiro nome) e outras pessoas podem apoiar
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="visibility"
            value="PRIVATE"
            defaultChecked={v.visibility === "PRIVATE"}
            className="size-4"
          />
          Privada: só você e a moderação veem
        </label>
      </fieldset>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Enviar para moderação
      </Button>
    </form>
  );
}
