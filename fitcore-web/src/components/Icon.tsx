import type { ReactNode } from 'react';

/** Íconos de la web: de línea, lienzo 24 × 24 y mismo trazo, como en la app. Toman el color del texto. */
const PATHS = {
  'arrow-up': <path d="M12 19.5v-15M5.5 11L12 4.5 18.5 11" />,
  'arrow-down': <path d="M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />,
  back: <path d="M14.5 6l-6 6 6 6" />,
  chevron: <path d="M9.5 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c1.2-4 4.1-5.8 7.5-5.8s6.3 1.8 7.5 5.8" />
    </>
  ),
  home: <path d="M4 10.5L12 4l8 6.5V20h-5v-5.5h-6V20H4z" />,
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M3 19.5c.9-3.3 3.2-5 6-5s5.1 1.7 6 5M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.8c1.7.6 2.9 2.1 3.5 4.7" />
    </>
  ),
  badge: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2.5" />
      <circle cx="12" cy="10.5" r="2.5" />
      <path d="M8 16.5c.8-1.6 2.2-2.5 4-2.5s3.2.9 4 2.5" />
    </>
  ),
  chart: <path d="M4.5 19.5h15M7 16V11M12 16V6.5M17 16v-7" />,
  cash: (
    <>
      <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5v.01M17.5 14.5v.01" />
    </>
  ),
  receipt: <path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 11.5h6M9 15h3.5" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
    </>
  ),
  message: <path d="M5.5 4.5h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-4.5 3v-3a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM8 9.5h8M8 13h5" />,
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M3.5 8l8.5 6 8.5-6" />
    </>
  ),
  check: <path d="M4.5 12.5l5 5 10-11" />,
  settings: <path d="M4.5 7h9M17.5 7h2M4.5 17h2M10.5 17h9M15.5 4.5v5M8.5 14.5v5" />,
  box: <path d="M12 3.5l8.5 4.25v8.5L12 20.5l-8.5-4.25v-8.5zM3.5 7.75L12 12l8.5-4.25M12 12v8.5" />,
  minus: <path d="M5 12h14" />,
  sort: <path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4" />,
  edit: <path d="M4.5 19.5l1-4.5L15.3 5.2a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L9 18.5zM13.5 7l3.5 3.5" />,
  restock: <path d="M12 3.5l8.5 4.25V12M3.5 7.75v8.5L12 20.5M3.5 7.75L12 12l8.5-4.25M12 12v8.5M18 15v6M15 18h6" />,
  power: <path d="M12 3.5v8M7.2 6.5a7 7 0 1 0 9.6 0" />,
  list: <path d="M9 6.5h10.5M9 12h10.5M9 17.5h10.5M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M10.8 12.2L19.5 3.5M16 7l2.5 2.5M13.5 9.5L15.5 11.5" />
    </>
  ),
  card: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M3.5 10h17M7 15h3" />
    </>
  ),
  bank: <path d="M3.5 9.5L12 4.5l8.5 5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 19.5h17" />,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5.5M12 16.5v.01" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="svg-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
