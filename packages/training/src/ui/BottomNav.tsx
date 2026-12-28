import { Icon, type IconName } from '@fitcore/brand/Icons';

export type Tab = 'home' | 'stats' | 'meals' | 'health' | 'profile';

interface BottomNavProps {
  tab: Tab;
  /** Pestañas de la app, en orden; por omisión Entrenamiento y Perfil. */
  tabs?: Tab[];
  onChange: (tab: Tab) => void;
}

const TABS: Record<Tab, { label: string; icon: IconName }> = {
  home: { label: 'Entrenamiento', icon: 'dumbbell' },
  stats: { label: 'Estadísticas', icon: 'chart' },
  meals: { label: 'Comidas', icon: 'meal' },
  health: { label: 'Salud', icon: 'heart' },
  profile: { label: 'Perfil', icon: 'user' },
};

const DEFAULT_TABS: Tab[] = ['home', 'profile'];

export function BottomNav({ tab, tabs = DEFAULT_TABS, onChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {tabs.map((value) => ({ value, ...TABS[value] })).map(({ value, label, icon }) => (
        <button
          key={value}
          type="button"
          className={tab === value ? 'nav-item is-on' : 'nav-item'}
          aria-label={label}
          aria-current={tab === value ? 'page' : undefined}
          onClick={() => onChange(value)}
        >
          <Icon name={icon} size="md" />
        </button>
      ))}
    </nav>
  );
}
