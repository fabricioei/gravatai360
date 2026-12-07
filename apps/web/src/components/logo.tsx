import { cn } from "@g360/ui";

/**
 * Marca Gravataí360: o "G" de Gravataí desenhado como um giro de 360°,
 * com o ponto de localização (turquesa) no centro.
 * O traço usa `currentColor`, então acompanha o tema claro/escuro e o alto contraste.
 * Arquivos oficiais (SVG) em docs/marca/.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <path
        d="M24.67 9.23A11 11 0 1 0 27 16H18"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14.5" cy="16" r="2.75" fill="#24C6C8" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      {/* Com a letra ampliada (até 150%) no celular, a marca não empurra os botões do cabeçalho para fora. */}
      <span className="text-[min(1.125rem,5.4vw)] sm:text-lg">
        Gravataí<span className="text-accent-strong">360</span>
      </span>
    </span>
  );
}
