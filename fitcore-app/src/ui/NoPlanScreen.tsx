import { Logo } from '@fitcore/brand/Logo';

/** Aún no hay plan: el coach lo arma en la web después de la evaluación. */
export function NoPlanScreen({ offline }: { offline: boolean }) {
  return (
    <div className="screen account">
      <div className="account-brand">
        <Logo size={180} name="FitCore" />
      </div>
      <div className="account-heading">
        <h1 className="title">{offline ? 'Sin conexión' : 'Tu plan está en preparación'}</h1>
        <p className="muted small">
          {offline
            ? 'Conéctate a internet para descargar el plan que armó tu coach.'
            : 'Tu coach arma tu plan después de la evaluación. Cuando esté listo aparecerá aquí.'}
        </p>
      </div>
    </div>
  );
}
