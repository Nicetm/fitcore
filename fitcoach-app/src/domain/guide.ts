/**
 * Guía de primer uso, que se recorre una sola vez: bienvenida, configurar datos, medidas, rutina y avisos; luego un recorrido por
 * el inicio y otro por la primera sesión.
 */
export type GuideStep = 'bienvenida' | 'datos' | 'medidas' | 'plan' | 'avisos' | 'listo' | 'inicio' | 'sesion';

export type SetupStep = 'datos' | 'medidas' | 'plan' | 'avisos';

/** Lo que se configura antes de entrar a la app, en este orden. */
export const SETUP_STEPS: SetupStep[] = ['datos', 'medidas', 'plan', 'avisos'];

/** Los recorridos sobre la app, que se pueden volver a ver desde Ajustes. */
export const TOUR_STEPS: GuideStep[] = ['inicio', 'sesion'];

/** La guía completa: para quien ya configuró la app (por ejemplo, en otro teléfono o antes de que existiera la guía). */
export const ALL_GUIDE_STEPS: GuideStep[] = ['bienvenida', ...SETUP_STEPS, 'listo', 'inicio', 'sesion'];

/** Pasos hechos en el teléfono o en el respaldo, sin repetir. */
export function mergeGuide(a: GuideStep[], b: GuideStep[]): GuideStep[] {
  return [...new Set([...a, ...b])];
}
