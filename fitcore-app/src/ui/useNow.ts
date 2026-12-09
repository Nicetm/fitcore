import { useEffect, useState } from 'react';

/**
 * Reloj de pantalla basado en la hora del sistema (`Date.now()`).
 * Se actualiza cada `intervalMs` y también al volver a la app desde segundo plano.
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    refresh();
    const interval = setInterval(refresh, intervalMs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [intervalMs]);

  return now;
}
