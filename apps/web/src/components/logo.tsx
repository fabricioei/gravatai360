import { cn } from "@g360/ui";

/** Marca Gravataí360: anel de 360° com segmento turquesa. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" fill="#0B192C" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="#1E3553" strokeWidth="3.2" />
      <path
        d="M16 7a9 9 0 0 1 8.66 11.47"
        fill="none"
        stroke="#24C6C8"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.6" fill="#24C6C8" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className="text-lg">
        Gravataí<span className="text-accent-strong">360</span>
      </span>
    </span>
  );
}
