import { Icon } from '@fitcore/brand/Icons';
import type { BackupStatus, CloudBackup } from '../useCloudBackup';

const STATUS_TEXT: Record<BackupStatus, string> = {
  off: 'Tus datos están solo en este teléfono.',
  syncing: 'Respaldando…',
  saved: 'Respaldado. Si cambias de teléfono, entra con la misma cuenta.',
  error: 'No se pudo respaldar. Revisa tu conexión; se reintenta con el próximo cambio.',
};

/** Respaldo opcional con Google: entrar, ver si está al día y salir. */
export function BackupCard({ backup }: { backup: CloudBackup }) {
  const { user, status } = backup;
  return (
    <div className="row-card">
      <span className="thumb" aria-hidden="true">
        <Icon name="refresh" size="md" />
      </span>
      <span className="row-main row-stack">
        <span className="item-text">{user ? (user.email ?? user.name ?? 'Cuenta de Google') : 'Respaldar con Google'}</span>
        <span className="muted small">{STATUS_TEXT[status]}</span>
      </span>
      <button type="button" className="text-button" disabled={status === 'syncing'} onClick={() => void (user ? backup.disconnect() : backup.connect())}>
        {user ? 'Salir' : 'Entrar'}
      </button>
    </div>
  );
}
