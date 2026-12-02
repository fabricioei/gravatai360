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
      <div className="container-page py-8 sm:py-12">
        {eyebrow && (
          <p className="text-sm font-semibold uppercase tracking-wider text-accent-strong">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && (
          <div className="mt-3 max-w-3xl text-base text-muted-foreground sm:text-lg">
            {description}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
