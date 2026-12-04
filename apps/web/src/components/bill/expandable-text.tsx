"use client";
import { useState } from "react";

/**
 * Texto longo (ementa) recolhido em poucas linhas, com "Ler a ementa completa".
 * O texto inteiro já vem no HTML (leitores de tela e buscadores leem tudo); só o corte é visual.
 */
export function ExpandableText({
  text,
  lines = 4,
  minChars = 320,
  className,
}: {
  text: string;
  lines?: 3 | 4 | 5;
  minChars?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const long = text.length > minChars;
  const clamp = { 3: "line-clamp-3", 4: "line-clamp-4", 5: "line-clamp-5" }[lines];
  return (
    <div className={className}>
      <p className={long && !open ? clamp : undefined}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="mt-2 text-[0.9375rem] font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
        >
          {open ? "Mostrar menos" : "Ler a ementa completa"}
        </button>
      )}
    </div>
  );
}
