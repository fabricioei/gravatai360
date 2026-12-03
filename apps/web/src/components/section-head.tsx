import type { ReactNode } from "react";

/**
 * Cabeçalho de seção do visual Luz: selo em pílula, título grande e apertado e uma linha de explicação.
 * Mesmo desenho em todas as páginas públicas (perfil, transparência, compras, impostos…).
 */
export function SectionHead({
  id,
  label,
  title,
  description,
  size = "lg",
  className,
}: {
  id?: string;
  label?: string;
  title: ReactNode;
  description?: ReactNode;
  /** "lg" para seções principais; "md" para subseções dentro de uma página de dados. */
  size?: "lg" | "md";
  className?: string;
}) {
  return (
    <div data-reveal className={className}>
      {label && <p className="pill">{label}</p>}
      <h2
        id={id}
        className={`${size === "lg" ? "display-2" : "section-title"} ${label ? "mt-4" : ""}`}
      >
        {title}
      </h2>
      {description && (
        <div className="mt-3 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
          {description}
        </div>
      )}
    </div>
  );
}
