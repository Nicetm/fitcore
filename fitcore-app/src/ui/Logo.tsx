interface LogoProps {
  size: number;
}

/** Marca de FitCore: mancuerna inclinada en naranja (misma figura que el ícono de la app). */
export function Logo({ size }: LogoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 108 108" aria-hidden="true" className="logo">
      <rect width="108" height="108" rx="26" fill="var(--bg)" />
      <g transform="rotate(-35 54 54)" fill="var(--accent)">
        <rect x="34" y="50" width="40" height="8" rx="4" />
        <rect x="24" y="36" width="10" height="36" rx="4" />
        <rect x="16" y="42" width="8" height="24" rx="3" />
        <rect x="74" y="36" width="10" height="36" rx="4" />
        <rect x="84" y="42" width="8" height="24" rx="3" />
      </g>
    </svg>
  );
}

export function LoadingScreen() {
  return (
    <div className="screen loading" role="status">
      <Logo size={96} />
      <p className="brand">
        FIT<span className="accent">CORE</span>
      </p>
      <p className="muted small">Cargando información…</p>
    </div>
  );
}
