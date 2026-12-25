import type { ReactNode } from 'react';

/**
 * Íconos de las apps, todos de línea (sin relleno) y con el mismo trazo: lienzo 24 × 24 y cada dibujo
 * ocupa el mismo cuadro (de 3,5 a 20,5) para que se vean del mismo tamaño. Toman el color del texto.
 * Única excepción: los puntos del menú ⋮, que con línea no se verían.
 */
const PATHS = {
  dumbbell: <path d="M7 6v12M17 6v12M3.5 9v6M20.5 9v6M7 12h10" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  chevron: <path d="M9.5 6l6 6-6 6" />,
  back: <path d="M14.5 6l-6 6 6 6" />,
  flame: <path d="M12 3.5c1.2 3.6 6.5 5.6 6.5 10.5a6.5 6.5 0 0 1-13 0c0-3.2 1.8-5 3.2-6.2.4 2.2 1.5 3.4 3.1 3.8.2-3.4-1-6-.1-8.1z" />,
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
    </>
  ),
  chart: <path d="M3.5 20.5h17M6.5 20.5v-6M11 20.5V9M15.5 20.5v-8M20 20.5V4.5" />,
  heart: <path d="M12 20.5s-8.5-5-8.5-11.2A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 8.5 2.8c0 6.2-8.5 11.2-8.5 11.2z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .9-1 1.6M12 16.6v.1" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4.5" />
      <path d="M3.5 20.5c1.3-4.4 4.5-6.4 8.5-6.4s7.2 2 8.5 6.4" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  logout: <path d="M10 3.5H6a2.5 2.5 0 0 0-2.5 2.5v12A2.5 2.5 0 0 0 6 20.5h4M15.5 7.5l4.5 4.5-4.5 4.5M20 12H9" />,
  play: <path d="M7 4.5v15L19.5 12z" />,
  check: <path d="M3.5 12.5l5.5 5.5L20.5 6.5" />,
  'arrow-up': <path d="M12 20.5v-17M5 10.5l7-7 7 7" />,
  'arrow-down': <path d="M12 3.5v17M5 13.5l7 7 7-7" />,
  equal: <path d="M3.5 9h17M3.5 15h17" />,
  'arrow-right': <path d="M3.5 12h17M13.5 5l7 7-7 7" />,
  refresh: <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6M20.5 3.5v5h-5" />,
  stop: <rect x="4.5" y="4.5" width="15" height="15" rx="3" />,
  pause: <path d="M8.5 4.5v15M15.5 4.5v15" />,
  mic: (
    <>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M3.5 8l8.5 6 8.5-6" />
    </>
  ),
  message: <path d="M5.5 4.5h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-4.5 3v-3a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM8 9.5h8M8 13h5" />,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />,
  home: <path d="M3.5 10.5L12 3.5l8.5 7v10h-5.5v-6h-6v6H3.5z" />,
  more: (
    <>
      <circle className="icon-fill" cx="12" cy="5" r="1.8" />
      <circle className="icon-fill" cx="12" cy="12" r="1.8" />
      <circle className="icon-fill" cx="12" cy="19" r="1.8" />
    </>
  ),
  barbell: <path d="M3.5 12h17M6.5 7v10M9 9v6M17.5 7v10M15 9v6" />,
  pullup: (
    <>
      <path d="M3.5 3.5h17M9 3.5l1.5 4.5M15 3.5L13.5 8M12 12.5v4.5M9 20.5l3-3.5 3 3.5" />
      <circle cx="12" cy="10.2" r="2.3" />
    </>
  ),
  press: <path d="M6.5 3.5v7M17.5 3.5v7M4 5.5v3M20 5.5v3M6.5 7h11M12 12v8.5M8.5 15.5L12 12l3.5 3.5" />,
  legs: <path d="M8.5 3.5c0 4 1 6 0 8.5l-2 8.5h4.5l1-6 1 6h4.5l-2-8.5c-1-2.5 0-4.5 0-8.5" />,
  kettlebell: (
    <>
      <path d="M8 9V7.5a4 4 0 0 1 8 0V9" />
      <circle cx="12" cy="14.5" r="6" />
    </>
  ),
  curl: <path d="M7 6v12M17 6v12M3.5 9v6M20.5 9v6M7 12h10" transform="rotate(-45 12 12)" />,
  core: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  /** Agua: gota. */
  drop: <path d="M12 3.5c3 4 6.5 7.6 6.5 11a6.5 6.5 0 0 1-13 0c0-3.4 3.5-7 6.5-11z" />,
  plus: <path d="M12 4.5v15M4.5 12h15" />,
  // Engranaje de Feather (licencia MIT), achicado al mismo cuadro que los demás sin adelgazar el trazo.
  settings: (
    <g transform="translate(12 12) scale(0.74) translate(-12 -12)">
      <circle cx="12" cy="12" r="3" vectorEffect="non-scaling-stroke" />
      <path
        vectorEffect="non-scaling-stroke"
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
      />
    </g>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Únicos tamaños permitidos: junto a texto, en miniaturas y botones, y destacado. */
const SIZES = { sm: 18, md: 22, lg: 32 } as const;
export type IconSize = keyof typeof SIZES;

export function Icon({ name, size = 'sm' }: { name: IconName; size?: IconSize }) {
  const pixels = SIZES[size];
  return (
    <svg className="icon" width={pixels} height={pixels} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
