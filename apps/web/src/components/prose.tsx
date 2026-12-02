import type { ReactNode } from "react";

export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="container-page py-8">
      <div className="max-w-3xl space-y-4 text-base leading-relaxed [&_a]:text-accent-strong [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-foreground/90 [&_ul]:space-y-1">
        {children}
      </div>
    </div>
  );
}
