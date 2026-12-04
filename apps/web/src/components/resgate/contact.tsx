"use client";
import { useId, useState } from "react";
import { Check, Copy, Mail, MessageCircle, PenLine } from "lucide-react";
import { Button, buttonVariants, cn } from "@g360/ui";
import { RESCUE } from "@g360/shared";

export interface PublicChannel {
  channel: "EMAIL" | "WHATSAPP" | "PHONE" | "WEBSITE" | string;
  value: string;
  sourceUrl: string;
}

const digits = (s: string) => s.replace(/\D/g, "");

/**
 * Contato respeitoso com um representante: a pessoa edita a mensagem e decide se envia, pelo próprio
 * e-mail ou WhatsApp. O site não envia nada e só usa canais institucionais públicos.
 */
export function ContactRepresentative({
  name,
  channels,
}: {
  name: string;
  channels: PublicChannel[];
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(
    RESCUE.contactTemplate.replace("vereador(a)", `vereador(a) ${name}`),
  );
  const [copied, setCopied] = useState(false);
  const id = useId();
  const email = channels.find((c) => c.channel === "EMAIL");
  const whats = channels.find((c) => c.channel === "WHATSAPP");
  const subject = "Resgate voluntário como política pública permanente";
  if (channels.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        Nenhum canal institucional público cadastrado ainda.
      </p>
    );
  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <PenLine aria-hidden="true" /> Escrever para {name.split(" ")[0]}
      </Button>
      {open && (
        <div id={id} className="mt-3 space-y-3">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Sua mensagem (edite como quiser)</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              maxLength={2000}
              className="w-full rounded-xl border border-border bg-surface p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {email && (
              <a
                className={buttonVariants({ size: "sm" })}
                href={`mailto:${email.value}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
              >
                <Mail aria-hidden="true" /> Abrir no meu e-mail
              </a>
            )}
            {whats && (
              <a
                className={cn(buttonVariants({ size: "sm" }), "bg-[#c8102e] hover:bg-[#a50d26]")}
                href={`https://wa.me/${digits(whats.value).replace(/^(?!55)/, "55")}?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle aria-hidden="true" /> Abrir no WhatsApp
              </a>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(text).then(() => setCopied(true));
              }}
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Copiado" : "Copiar texto"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            O Gravataí360 não envia mensagens: você decide se e como enviar, pelo seu aparelho.
          </p>
        </div>
      )}
    </div>
  );
}
