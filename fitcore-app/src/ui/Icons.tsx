import type { ReactNode } from 'react';

/** Íconos de línea de la app (24 × 24, trazo del color del texto). */
const PATHS = {
  dumbbell: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  chevron: <path d="M9.5 6l6 6-6 6" />,
  back: <path d="M14.5 6l-6 6 6 6" />,
  flame: <path d="M12 3.5c.8 3 4.8 5 4.8 9.6a4.8 4.8 0 0 1-9.6 0c0-2.4 1.4-3.9 2.4-4.8.3 1.7 1.1 2.6 2.3 2.9.2-2.8-.8-5.2.1-7.7z" />,
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  heart: <path d="M12 19.5s-7.5-4.5-7.5-9.8A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.4c0 5.3-7.5 9.8-7.5 9.8z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .9-1 1.6M12 16.6v.1" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c1.2-4 4-5.8 7.5-5.8s6.3 1.8 7.5 5.8" />
    </>
  ),
  play: <path className="icon-fill" d="M8 5.5v13l10.5-6.5z" />,
  barbell: <path d="M2.5 12h19M6 8v8M8.5 9.5v5M18 8v8M15.5 9.5v5" />,
  pullup: (
    <>
      <path d="M3 4h18M9 4l1.5 5M15 4l-1.5 5M12 13v5M9.5 21l2.5-3 2.5 3" />
      <circle cx="12" cy="11" r="2" />
    </>
  ),
  press: <path d="M6 5v6M18 5v6M4 7v2M20 7v2M6 8h12M12 12v8.5M9 15l3-3 3 3" />,
  legs: <path d="M9 3c0 4 1 6 0 9l-2 9h4l1-6.5 1 6.5h4l-2-9c-1-3 0-5 0-9" />,
  kettlebell: (
    <>
      <path d="M8.5 9.5V8a3.5 3.5 0 0 1 7 0v1.5" />
      <circle cx="12" cy="15" r="5.5" />
    </>
  ),
  curl: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" transform="rotate(-45 12 12)" />,
  core: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** Ícono por grupo muscular del catálogo, hasta que haya imágenes de cada ejercicio. */
const MUSCLE_ICONS: Record<string, IconName> = {
  Pecho: 'barbell',
  Espalda: 'pullup',
  Hombros: 'press',
  Piernas: 'legs',
  'Femorales y glúteos': 'kettlebell',
  Brazos: 'curl',
  Core: 'core',
};

export function MuscleIcon({ muscle, size = 22 }: { muscle: string; size?: number }) {
  return (
    <span className="thumb" aria-hidden="true">
      <Icon name={MUSCLE_ICONS[muscle] ?? 'dumbbell'} size={size} />
    </span>
  );
}
