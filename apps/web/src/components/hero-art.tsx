/**
 * Fundo sóbrio da área principal: azul-marinho da marca com o giro de 360° do logo
 * em traço fino, quase imperceptível. Substituir por fotografia com licença registrada
 * quando houver (ver STATUS.md › Pendências de conteúdo).
 */
export function HeroArt() {
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1200 600"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="g360-glow" cx="82%" cy="18%" r="55%">
          <stop offset="0" stopColor="#24C6C8" stopOpacity="0.14" />
          <stop offset="1" stopColor="#0B192C" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="600" fill="#0B192C" />
      <rect width="1200" height="600" fill="url(#g360-glow)" />
      <g fill="none" stroke="#FFFFFF" strokeLinecap="round">
        <path
          d="M1068 190A190 190 0 1 0 1108 307H955"
          strokeOpacity="0.05"
          strokeWidth="40"
          strokeLinejoin="round"
        />
      </g>
      <circle cx="892" cy="307" r="15" fill="#24C6C8" fillOpacity="0.5" />
    </svg>
  );
}
