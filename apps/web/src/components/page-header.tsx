import type { ReactNode } from "react";

/**
 * Cabeçalho de página: rótulo técnico, título de vitrine e descrição em coluna de leitura.
 * Sem faixa de fundo: um fio fino separa do conteúdo.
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
    <div className="container-page">
      <div className="border-b border-foreground/15 pb-10 pt-10 sm:pb-14 sm:pt-20">
        {eyebrow && (
          <p className="label-mono flex items-center gap-2.5 text-muted-foreground">
            <span className="size-1.5 rounded-full bg-accent-strong" aria-hidden="true" />
            {eyebrow}
          </p>
        )}
        <div className="mt-5 grid gap-x-10 gap-y-5 sm:mt-7 lg:grid-cols-12 lg:items-end">
          <h1 className="enter display-2 max-w-[18ch] text-balance lg:col-span-7 lg:text-[3.75rem]">
            {title}
          </h1>
          {description && (
            <div className="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg lg:col-span-5 lg:pb-1.5">
              {description}
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
