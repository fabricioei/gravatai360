"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { Button } from "@g360/ui";

/**
 * Compartilhar: usa o menu do próprio celular quando existe (navigator.share); senão abre opções
 * simples (WhatsApp, Facebook, copiar link). Sem scripts de terceiros: só links de compartilhamento.
 */
/**
 * Marca de onde veio a visita (?origem=whatsapp), para a contagem de visitas saber o que mais circula.
 * Não identifica ninguém: é o mesmo valor para todo mundo que compartilha pelo mesmo canal.
 */
export function withOrigin(url: string, origin: string) {
  try {
    const u = new URL(url);
    u.searchParams.set("origem", origin);
    return u.toString();
  } catch {
    return url;
  }
}

export function ShareButton({
  url,
  title,
  text,
  imageBase,
  fullWidth = false,
}: {
  url: string;
  title: string;
  text: string;
  /** Rota das imagens de compartilhamento (?formato=quadrado|retrato|story). */
  imageBase?: string;
  /** Ocupa a largura toda (botões lado a lado em grade). */
  fullWidth?: boolean;
}) {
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
        await navigator.share({ url: withOrigin(url, "celular"), title, text });
        return;
      } catch {
        // cancelado pela pessoa: abre as opções
      }
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(withOrigin(url, "link"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  /** Stories: manda a imagem vertical pelo menu do celular (Instagram aparece lá); senão, baixa. */
  async function story() {
    if (!imageBase) return;
    try {
      const res = await fetch(`${imageBase}?formato=story`);
      const blob = await res.blob();
      const file = new File([blob], "gravatai360-story.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text: withOrigin(url, "instagram") });
        return;
      }
    } catch {
      // segue para o download
    }
    const a = document.createElement("a");
    a.href = `${imageBase}?formato=story&baixar=1`;
    a.download = "gravatai360-story.png";
    a.click();
  }

  const message = `${text}\n${withOrigin(url, "whatsapp")}`;
  const item =
    "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="relative" ref={box}>
      <Button
        type="button"
        variant="outline"
        size="md"
        className={fullWidth ? "w-full" : undefined}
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
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(withOrigin(url, "facebook"))}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Facebook
          </a>
          {imageBase && (
            <>
              <button type="button" className={item} onClick={story}>
                Instagram Stories
              </button>
              <p className="px-3 pb-1 pt-2 text-xs text-muted-foreground">Baixar imagem</p>
              {(
                [
                  ["quadrado", "Quadrada · 1080 × 1080"],
                  ["retrato", "Retrato · 1080 × 1350"],
                  ["story", "Story · 1080 × 1920"],
                ] as const
              ).map(([f, label]) => (
                <a key={f} className={item} href={`${imageBase}?formato=${f}&baixar=1`} download>
                  <Download className="size-4" aria-hidden="true" />
                  {label}
                </a>
              ))}
              <div className="my-1 border-t border-border" />
            </>
          )}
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
