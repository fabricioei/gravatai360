"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button, Input, Label, cn } from "@g360/ui";
import {
  RESCUE_AUTHOR_KINDS,
  RESCUE_GROUPS,
  RESCUE_INSTITUTIONS,
  RESCUE_PILLARS,
} from "@g360/shared";
import {
  confirmSignature,
  postMessage,
  removeMessage,
  revokeSignature,
  signPetition,
  suggestSolution,
  type FormState,
} from "@/app/resgate-voluntario/actions";
import { getMuralImage, useMuralImage } from "./mural-image";

const textarea =
  "w-full rounded-xl border border-border bg-surface p-4 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-danger";

function Feedback({ state }: { state: FormState }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state) ref.current?.focus();
  }, [state]);
  if (!state) return null;
  return (
    <p
      ref={ref}
      tabIndex={-1}
      role={state.ok ? "status" : "alert"}
      className={cn(
        "rounded-2xl p-4 text-sm outline-none",
        state.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
      )}
    >
      {state.message}
    </p>
  );
}

/** Armadilha para robôs + instante em que o formulário apareceu. */
function AntiSpam() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.value = String(Date.now());
  }, []);
  return (
    <>
      <input ref={ref} type="hidden" name="startedAt" defaultValue="" />
      <div aria-hidden="true" className="hidden">
        <label>
          Não preencha <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
    </>
  );
}

function Check2({
  name,
  required,
  children,
  invalid,
}: {
  name: string;
  required?: boolean;
  children: React.ReactNode;
  invalid?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
      <input
        type="checkbox"
        name={name}
        required={required}
        aria-invalid={invalid}
        className="mt-1 size-5 shrink-0 accent-[#c8102e]"
      />
      <span>{children}</span>
    </label>
  );
}

const RED_BTN = "bg-[#c8102e] text-white hover:bg-[#a50d26]";

export function PetitionForm({
  neighborhoods,
  open,
  mailReady,
}: {
  neighborhoods: string[];
  open: boolean;
  mailReady: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(signPetition, null);
  const bad = (f: string) => (state && !state.ok && state.field === f) || undefined;
  if (state?.ok)
    return (
      <div className="space-y-4">
        <Feedback state={state} />
        <p className="text-sm text-muted-foreground">
          Enquanto isso, crie sua foto de apoio e chame mais gente.
        </p>
      </div>
    );
  if (!open)
    return (
      <p className="rounded-2xl bg-surface p-4 text-sm">
        O abaixo-assinado não está recebendo novas assinaturas no momento.
      </p>
    );
  return (
    <form action={action} className="space-y-5" noValidate={false}>
      <Feedback state={state} />
      {!mailReady && (
        <p className="rounded-2xl bg-warning/10 p-4 text-sm text-warning">
          A confirmação por e-mail está temporariamente indisponível. A assinatura volta a funcionar
          assim que o envio de e-mails for ligado.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="rv-name">Nome completo</Label>
          <Input
            id="rv-name"
            name="name"
            required
            minLength={3}
            maxLength={120}
            autoComplete="name"
            aria-invalid={bad("name")}
          />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="rv-bairro">Bairro</Label>
          <Input
            id="rv-bairro"
            name="neighborhood"
            required
            minLength={2}
            maxLength={80}
            list={neighborhoods.length ? "rv-bairros" : undefined}
            autoComplete="address-level3"
            aria-invalid={bad("neighborhood")}
          />
          {neighborhoods.length > 0 && (
            <datalist id="rv-bairros">
              {neighborhoods.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          )}
        </div>
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="rv-email">E-mail (para confirmar a assinatura)</Label>
        <Input
          id="rv-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          inputMode="email"
          aria-invalid={bad("email")}
          aria-describedby="rv-email-ajuda"
        />
        <p id="rv-email-ajuda" className="text-xs text-muted-foreground">
          Não aparece no site. É apagado depois da confirmação; fica só um código que impede
          assinatura repetida.
        </p>
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="rv-msg">Mensagem (opcional)</Label>
        <textarea
          id="rv-msg"
          name="message"
          rows={3}
          maxLength={500}
          className={textarea}
          aria-describedby="rv-msg-ajuda"
        />
        <p id="rv-msg-ajuda" className="text-xs text-muted-foreground">
          Pode aparecer no mural depois da moderação, sem o seu e-mail.
        </p>
      </div>
      <div className="space-y-3">
        <Check2 name="consent" required invalid={bad("consent")}>
          Autorizo o Gravataí360 a tratar meu nome, bairro e e-mail para registrar e confirmar esta
          manifestação e para o relatório agregado da campanha, conforme a{" "}
          <Link href="/privacidade" className="underline underline-offset-2">
            política de privacidade
          </Link>
          . Posso retirar a assinatura quando quiser pelo link do e-mail.
        </Check2>
        <Check2 name="publishName">
          Autorizo publicar meu nome e bairro na lista de apoiadores e no relatório entregue à
          Câmara (opcional).
        </Check2>
      </div>
      <AntiSpam />
      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className={cn("w-full sm:w-auto", RED_BTN)}
      >
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Assinar e confirmar por
        e-mail
      </Button>
    </form>
  );
}

export function MuralForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    async (prev: FormState, fd: FormData) => {
      fd.delete("photo");
      if (fd.get("photoConsent") === "on") {
        const img = getMuralImage();
        if (img) fd.set("photo", new File([img], "apoio.jpg", { type: "image/jpeg" }));
      }
      return postMessage(prev, fd);
    },
    null,
  );
  const image = useMuralImage();
  const [copied, setCopied] = useState(false);
  if (state?.ok)
    return (
      <div className="space-y-4">
        <Feedback state={state} />
        {state.removeUrl && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <code className="min-w-0 break-all rounded-lg bg-surface px-3 py-2">
              {state.removeUrl}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard?.writeText(state.removeUrl!).then(() => setCopied(true));
              }}
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Copiado" : "Copiar link"}
            </Button>
          </div>
        )}
      </div>
    );
  return (
    <form action={action} className="space-y-5">
      <Feedback state={state} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="mu-name">Nome (opcional)</Label>
          <Input id="mu-name" name="name" maxLength={80} autoComplete="given-name" />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="mu-bairro">Bairro (opcional)</Label>
          <Input id="mu-bairro" name="neighborhood" maxLength={80} />
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Para quem é o seu apoio?</legend>
        <div className="mt-2 grid gap-2">
          {RESCUE_GROUPS.map((g, i) => (
            <label
              key={g.value}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-sm transition-colors has-[:checked]:border-[#c8102e] has-[:checked]:bg-[#c8102e]/5"
            >
              <input
                type="radio"
                name="supportFor"
                value={g.value}
                required
                defaultChecked={i === 2}
                className="size-5 shrink-0 accent-[#c8102e]"
              />
              <span className="flex shrink-0 -space-x-2" aria-hidden="true">
                {(g.value === "ambos"
                  ? RESCUE_INSTITUTIONS
                  : RESCUE_INSTITUTIONS.filter((x) => x.value === g.value)
                ).map((x) => (
                  <span
                    key={x.value}
                    className="grid size-9 place-items-center rounded-full bg-white p-0.5 ring-2 ring-background"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- logo estático pequeno */}
                    <img
                      src={x.logo}
                      alt=""
                      width={36}
                      height={36}
                      className="size-full object-contain"
                    />
                  </span>
                ))}
              </span>
              <span className="min-w-0">{g.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="mu-msg">Mensagem de apoio</Label>
        <textarea
          id="mu-msg"
          name="message"
          rows={3}
          maxLength={500}
          className={textarea}
          aria-invalid={(state && !state.ok && state.field === "message") || undefined}
        />
      </div>
      <div className="space-y-3">
        <Check2 name="publishConsent" required>
          Autorizo publicar este recado no mural da campanha.
        </Check2>
        <label
          className={cn(
            "flex items-start gap-3 text-sm leading-relaxed",
            image ? "cursor-pointer" : "opacity-60",
          )}
        >
          <input
            type="checkbox"
            name="photoConsent"
            disabled={!image}
            className="mt-1 size-5 shrink-0 accent-[#c8102e]"
          />
          <span>
            Autorizo publicar no mural a imagem com moldura que criei acima (com a minha foto).
            {!image && " Crie sua imagem com foto no passo anterior para habilitar."}
          </span>
        </label>
      </div>
      <AntiSpam />
      <Button type="submit" size="lg" disabled={pending} className={RED_BTN}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Enviar meu recado
      </Button>
      <p className="text-xs text-muted-foreground">
        Recados e fotos só aparecem depois da moderação. Você recebe um link para apagar quando
        quiser.
      </p>
    </form>
  );
}

/** Botão de confirmação/retirada/remoção a partir do link do e-mail. */
export function TokenAction({
  kind,
  token,
}: {
  kind: "confirmar" | "revogar" | "remover";
  token: string;
}) {
  const fn =
    kind === "confirmar" ? confirmSignature : kind === "revogar" ? revokeSignature : removeMessage;
  const [state, action, pending] = useActionState<FormState, FormData>(fn, null);
  const label =
    kind === "confirmar"
      ? "Confirmar minha assinatura"
      : kind === "revogar"
        ? "Retirar assinatura e apagar meus dados"
        : "Apagar meu recado";
  return (
    <form action={action} className="space-y-4">
      <Feedback state={state} />
      {!state?.ok && (
        <>
          <input type="hidden" name="t" value={token} />
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            variant={kind === "confirmar" ? "primary" : "danger"}
            className={kind === "confirmar" ? RED_BTN : undefined}
          >
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />} {label}
          </Button>
        </>
      )}
      {state?.ok && (
        <Link href="/resgate-voluntario" className="inline-block text-sm font-medium underline">
          Voltar para a campanha
        </Link>
      )}
    </form>
  );
}

export function SuggestionForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(suggestSolution, null);
  if (state?.ok) return <Feedback state={state} />;
  return (
    <form action={action} className="space-y-5">
      <Feedback state={state} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="su-pillar">Sobre qual ponto?</Label>
          <select
            id="su-pillar"
            name="pillar"
            required
            className="h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-base"
          >
            {RESCUE_PILLARS.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="su-kind">Você é</Label>
          <select
            id="su-kind"
            name="authorKind"
            required
            className="h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-base"
          >
            {RESCUE_AUTHOR_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="su-name">Nome (opcional)</Label>
          <Input id="su-name" name="name" maxLength={120} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="su-org">Organização ou formação (opcional)</Label>
          <Input id="su-org" name="organization" maxLength={160} />
        </div>
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="su-text">Sua sugestão</Label>
        <textarea
          id="su-text"
          name="text"
          rows={5}
          required
          minLength={20}
          maxLength={3000}
          className={textarea}
        />
      </div>
      <Check2 name="publishName">Autorizo mostrar meu nome junto da sugestão, se publicada.</Check2>
      <AntiSpam />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Enviar sugestão
      </Button>
    </form>
  );
}
