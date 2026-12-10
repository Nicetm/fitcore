import { formatLongDate, membershipStatus } from '@fitcore/shared/membership';
import { Logo } from './Logo';
import { Sheet } from './Sheet';

interface BlockedProps {
  lastDay: string | null;
  onRetry: () => void;
  onSignOut: () => void;
}

/** Membresía vencida: la app se bloquea hasta renovar en el gimnasio. Los datos no se borran. */
export function MembershipBlockedScreen({ lastDay, onRetry, onSignOut }: BlockedProps) {
  return (
    <div className="screen account">
      <div className="account-brand">
        <Logo size={72} />
      </div>
      <div className="account-heading">
        <h1 className="title">Tu plan venció</h1>
        <p className="muted small">
          {lastDay ? `Estuvo vigente hasta el ${formatLongDate(lastDay)}. ` : ''}Renuévalo en el gimnasio para seguir entrenando. Tus datos y tu progreso se mantienen.
        </p>
      </div>
      <button type="button" className="button button-primary button-block" onClick={onRetry}>
        Ya renové, revisar de nuevo
      </button>
      <button type="button" className="link-button account-note" onClick={onSignOut}>
        Cerrar sesión
      </button>
    </div>
  );
}

/** Aviso de vencimiento durante la última semana de la membresía. */
export function RenewalNoticeSheet({ lastDay, onClose }: { lastDay: string; onClose: () => void }) {
  const status = membershipStatus(lastDay);
  const daysLeft = status.kind === 'por-vencer' ? status.daysLeft : 0;
  const when = daysLeft === 0 ? 'Hoy es el último día' : daysLeft === 1 ? 'Mañana es el último día' : `Quedan ${daysLeft} días`;

  return (
    <Sheet title="Tu plan está por vencer" onClose={onClose}>
      <p className="muted small">
        {when} de tu plan (vigente hasta el {formatLongDate(lastDay)}). Renuévalo en el gimnasio para no perder el acceso a la app.
      </p>
      <div className="sheet-actions">
        <button type="button" className="button button-primary button-block" onClick={onClose}>
          Entendido
        </button>
      </div>
    </Sheet>
  );
}
