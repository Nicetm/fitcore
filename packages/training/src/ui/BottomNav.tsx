import { Icon, type IconName } from '@fitcore/brand/Icons';

export type Tab = 'home' | 'profile';

interface BottomNavProps {
  tab: Tab;
  onChange: (tab: Tab) => void;
}

const TABS: { value: Tab; label: string; icon: IconName }[] = [
  { value: 'home', label: 'Inicio', icon: 'home' },
  { value: 'profile', label: 'Perfil', icon: 'user' },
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
          <Icon name={icon} size="md" />
          {label}
        </button>
      ))}
    </nav>
  );
}
