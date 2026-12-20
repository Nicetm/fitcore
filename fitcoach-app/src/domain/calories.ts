import type { Place } from './types';

/**
 * Gasto de una sesión en MET (múltiplos del gasto en reposo), según el Compendio de Actividades Físicas
 * (Ainsworth et al.): entrenamiento con pesas en el gimnasio y ejercicios en casa de esfuerzo moderado.
 */
const METS: Record<Place, number> = { gimnasio: 5, casa: 3.8 };

const MS_PER_HOUR = 3_600_000;

/** Calorías estimadas de una sesión: MET × peso (kg) × horas. */
export function sessionKcal(place: Place, durationMs: number, weightKg: number): number {
  return Math.round(METS[place] * weightKg * (durationMs / MS_PER_HOUR));
}
