import { formatLongDate, membershipStatus } from '@fitcore/shared/membership';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Logo } from '@fitcore/brand/Logo';
import { Sheet } from '@fitcore/training/ui/Sheet';

interface BlockedProps {
  lastDay: string | null;
  onRenew: () => void;
  onRetry: () => void;
  onSignOut: () => void;
}

/** Membresía vencida: la app se bloquea hasta renovar. Los datos no se borran. */
export function MembershipBlockedScreen({ lastDay, onRenew, onRetry, onSignOut }: BlockedProps) {
  return (
    <div className="screen account">
      <div className="account-brand">
        <Logo size={180} name="FitCore" />
      </div>
      <div className="account-heading">
        <h1 className="title">Tu plan venció</h1>
        <p className="muted small">
          {lastDay ? `Estuvo vigente hasta el ${formatLongDate(lastDay)}. ` : ''}Renuévalo para seguir entrenando. Tus datos y tu progreso se mantienen.
        </p>
      </div>
      <ActionButton icon="refresh" label="Renovar plan" onClick={onRenew} />
      <ActionButton icon="check" label="Ya renové, revisar de nuevo" variant="ghost" onClick={onRetry} />
      <button type="button" className="link-button account-note" onClick={onSignOut}>
        Cerrar sesión
      </button>
    </div>
  );
}

/** Aviso de vencimiento durante la última semana de la membresía. */
export function RenewalNoticeSheet({ lastDay, onRenew, onClose }: { lastDay: string; onRenew: () => void; onClose: () => void }) {
  const status = membershipStatus(lastDay);
  const daysLeft = status.kind === 'por-vencer' ? status.daysLeft : 0;
  const when = daysLeft === 0 ? 'Hoy es el último día' : daysLeft === 1 ? 'Mañana es el último día' : `Quedan ${daysLeft} días`;

  return (
    <Sheet title="Tu plan está por vencer" onClose={onClose}>
      <p className="muted small">
        {when} de tu plan (vigente hasta el {formatLongDate(lastDay)}). Renuévalo para no perder el acceso a la app.
      </p>
      <div className="sheet-actions">
        <ActionButton icon="clock" label="Más tarde" variant="ghost" width="grow" onClick={onClose} />
        <ActionButton icon="refresh" label="Renovar" width="grow" onClick={onRenew} />
      </div>
    </Sheet>
  );
}
