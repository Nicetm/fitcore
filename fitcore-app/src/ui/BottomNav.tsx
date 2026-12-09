export type Tab = 'home' | 'profile';

interface BottomNavProps {
  tab: Tab;
  onChange: (tab: Tab) => void;
}

const TABS: { value: Tab; label: string; icon: string }[] = [
  { value: 'home', label: 'Inicio', icon: 'M3 10.5 L10 4 L17 10.5 V17 H12.5 V12.5 H7.5 V17 H3 Z' },
  { value: 'profile', label: 'Perfil', icon: 'M10 10 A3.5 3.5 0 1 0 10 3 A3.5 3.5 0 1 0 10 10 Z M3.5 17.5 C4.5 13.5 15.5 13.5 16.5 17.5 Z' },
];

export function BottomNav({ tab, onChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {TABS.map(({ value, label, icon }) => (
        <button
          key={value}
          type="button"
          className={tab === value ? 'nav-item is-on' : 'nav-item'}
          aria-current={tab === value ? 'page' : undefined}
          onClick={() => onChange(value)}
        >
          <svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true">
            <path d={icon} />
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
