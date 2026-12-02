/**
 * Ilustração abstrata (malha urbana estilizada) usada enquanto não há fotografia
 * licenciada e verificável de Gravataí. Substituir por imagem com licença registrada
 * (ver STATUS.md › Pendências de conteúdo).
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
        <radialGradient id="g360-glow" cx="78%" cy="30%" r="60%">
          <stop offset="0" stopColor="#24C6C8" stopOpacity="0.28" />
          <stop offset="1" stopColor="#0B192C" stopOpacity="0" />
        </radialGradient>
        <pattern id="g360-grid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M48 0H0V48" fill="none" stroke="#24C6C8" strokeOpacity="0.07" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="1200" height="600" fill="#0B192C" />
      <rect width="1200" height="600" fill="url(#g360-grid)" />
      <rect width="1200" height="600" fill="url(#g360-glow)" />
      <g fill="none" stroke="#24C6C8" strokeLinecap="round">
        <path
          d="M640 520 C 720 420, 760 360, 900 330 S 1120 250, 1220 180"
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        <path
          d="M560 80 C 680 160, 780 180, 900 160 S 1100 120, 1220 140"
          strokeOpacity="0.18"
          strokeWidth="1.5"
        />
        <path
          d="M700 600 L 760 420 L 980 380 L 1060 240 L 1200 220"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
        <circle cx="900" cy="330" r="120" strokeOpacity="0.12" strokeWidth="1.5" />
        <circle cx="900" cy="330" r="200" strokeOpacity="0.07" strokeWidth="1.5" />
      </g>
      <g fill="#24C6C8">
        <circle cx="900" cy="330" r="6" />
        <circle cx="760" cy="420" r="4" fillOpacity="0.7" />
        <circle cx="1060" cy="240" r="4" fillOpacity="0.7" />
        <circle cx="980" cy="380" r="3" fillOpacity="0.5" />
      </g>
    </svg>
  );
}
