import { createContext, useContext } from 'react';
import type { Session } from '../domain/types';

/**
 * Calorías estimadas de una sesión. Las calcula la app que lo provee (FitCoach, que conoce el peso del usuario); sin
 * proveedor (FitCore) el resumen y el detalle del día no las muestran.
 */
export const SessionKcalContext = createContext<((session: Session) => number) | undefined>(undefined);

export function useSessionKcal(): ((session: Session) => number) | undefined {
  return useContext(SessionKcalContext);
}
