import type { ReactNode } from "react";

/**
 * Cabeçalho de página aberto, sobre o branco: selo curto, título grande e apertado, descrição em cinza
 * e, abaixo, ações e selos. Mesmo desenho em todas as páginas públicas.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="container-page pb-2 pt-8 sm:pt-14">
      {eyebrow && <p className="pill">{eyebrow}</p>}
      <h1
        data-reveal
        className={`max-w-[22ch] text-balance text-[2.375rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-5xl lg:text-[3.75rem] ${eyebrow ? "mt-5" : ""}`}
      >
        {title}
      </h1>
      {description && (
        <div className="mt-4 max-w-[54ch] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground sm:text-xl">
          {description}
        </div>
      )}
      {children}
    </div>
  );
}
