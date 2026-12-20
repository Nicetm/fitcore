import { Logo } from './Logo';

type AppName = 'FitCore' | 'FitCoach';

const NAME_PREFIX = 'Fit';

/** Pantalla de carga de las apps: emblema, nombre y aviso. */
export function LoadingScreen({ name }: { name: AppName }) {
  return (
    <div className="screen loading" role="status">
      <Logo size={200} name={name} />
      <p className="brand">
        {NAME_PREFIX.toUpperCase()}
        <span className="accent">{name.slice(NAME_PREFIX.length).toUpperCase()}</span>
      </p>
      <p className="muted small">Cargando información…</p>
    </div>
  );
}
