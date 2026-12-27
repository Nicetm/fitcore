import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useState } from 'react';

interface RestoreFailedScreenProps {
  onRetry: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

/**
 * Se entró a la cuenta pero no se pudo traer el respaldo y el teléfono está vacío. No se sigue a la configuración: un
 * perfil nuevo pisaría el que está en la cuenta.
 */
export function RestoreFailedScreen({ onRetry, onSignOut }: RestoreFailedScreenProps) {
  const [working, setWorking] = useState(false);
  const run = (action: () => Promise<void>) => {
    setWorking(true);
    void action().finally(() => setWorking(false));
  };
  return (
    <div className="screen home">
      <h1 className="title">No pude traer tus datos</h1>
      <p className="banner">Para no perder lo que tienes en tu cuenta, necesito traerlo antes de seguir. Revisa tu conexión a internet.</p>
      <ActionButton icon="refresh" label={working ? 'Intentando…' : 'Reintentar'} disabled={working} onClick={() => run(onRetry)} />
      <ActionButton variant="ghost" icon="logout" label="Cerrar sesión" disabled={working} onClick={() => run(onSignOut)} />
    </div>
  );
}
