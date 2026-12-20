import { createContext, useContext } from 'react';

/**
 * Si una persona (el coach del gimnasio) ve lo que hace el alumno. En FitCore sí; en FitCoach no,
 * porque la app es el coach, así que no se promete que alguien revise los cambios.
 */
export const HumanCoachContext = createContext(true);

export function useHumanCoach(): boolean {
  return useContext(HumanCoachContext);
}

/** Cierre de los avisos de ajuste por molestia: « Tu coach verá el cambio.» solo si hay un coach que lo vea. */
export function useCoachSeesChange(): string {
  return useHumanCoach() ? ' Tu coach verá el cambio.' : '';
}
