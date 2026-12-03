"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { Button } from "@g360/ui";

/**
 * Compartilhar: usa o menu do próprio celular quando existe (navigator.share); senão abre opções
 * simples (WhatsApp, Facebook, copiar link). Sem scripts de terceiros: só links de compartilhamento.
 */
export function ShareButton({ url, title, text }: { url: string; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function share() {
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ url, title, text });
        return;
      } catch {
        // cancelado pela pessoa: abre as opções
      }
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  const message = `${text}\n${url}`;
  const item =
    "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="relative" ref={box}>
      <Button
        type="button"
        variant="outline"
        size="md"
        onClick={share}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Share2 aria-hidden="true" /> Compartilhar
      </Button>
      {open && (
        <div className="absolute left-0 z-20 mt-2 w-60 rounded-xl border border-border bg-surface p-1.5 shadow-lg sm:left-auto sm:right-0">
          <a
            className={item}
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp
          </a>
          <a
            className={item}
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Facebook
          </a>
          <button type="button" className={item} onClick={copy}>
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Link2 className="size-4" aria-hidden="true" />
            )}
            {copied ? "Link copiado" : "Copiar link"}
          </button>
          <span className="sr-only" aria-live="polite">
            {copied ? "Link copiado" : ""}
          </span>
        </div>
      )}
    </div>
  );
}
