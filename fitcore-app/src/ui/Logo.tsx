import { Logo } from '@fitcore/brand/Logo';

export function LoadingScreen() {
  return (
    <div className="screen loading" role="status">
      <Logo size={200} name="FitCore" />
      <p className="brand">
        FIT<span className="accent">CORE</span>
      </p>
      <p className="muted small">Cargando información…</p>
    </div>
  );
}
