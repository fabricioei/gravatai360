import type { ReactNode } from "react";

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
    <div className="border-b border-border bg-surface">
      <div className="container-page pb-10 pt-10 sm:pb-14 sm:pt-16">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-2 max-w-4xl text-[2rem] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-5xl">
          {title}
        </h1>
        {description && (
          <div className="mt-4 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            {description}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
