import type { ReactNode } from "react";

/**
 * Cabeçalho de página em cartão: rótulo técnico, título e descrição logo abaixo, e ações/selos.
 * Mesmo desenho do cabeçalho das matérias da Câmara, para todas as páginas terem a mesma hierarquia.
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
    <div className="container-page pt-6 sm:pt-10">
      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-8">
        {eyebrow && (
          <p className="label-mono flex items-center gap-2.5 text-muted-foreground">
            <span className="size-1.5 rounded-full bg-accent-strong" aria-hidden="true" />
            {eyebrow}
          </p>
        )}
        <h1
          className={`enter max-w-[24ch] text-balance text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl ${eyebrow ? "mt-4" : ""}`}
        >
          {title}
        </h1>
        {description && (
          <div className="mt-3 max-w-3xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            {description}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
