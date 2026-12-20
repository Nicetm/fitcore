import type { Intensity, Place } from './types';

export const PLACES: Place[] = ['gimnasio', 'casa'];

export const PLACE_LABELS: Record<Place, string> = {
  gimnasio: 'Gimnasio',
  casa: 'Casa',
};

export const INTENSITIES: Intensity[] = ['suave', 'moderada', 'intensa'];

export const INTENSITY_LABELS: Record<Intensity, string> = { suave: 'Suave', moderada: 'Moderada', intensa: 'Intensa' };

/**
 * Gasto de cada entrenamiento en MET (múltiplos del gasto en reposo), aproximados a partir del Compendio de Actividades
 * Físicas (Ainsworth et al.): entrenamiento con pesas en el gimnasio y ejercicios con el propio peso en casa.
 */
const METS: Record<Place, Record<Intensity, number>> = {
  gimnasio: { suave: 3.5, moderada: 5, intensa: 6 },
  casa: { suave: 2.8, moderada: 3.8, intensa: 8 },
};

/** Calorías estimadas de un entrenamiento: MET × peso (kg) × horas. */
export function activityKcal(place: Place, intensity: Intensity, minutes: number, weightKg: number): number {
  return Math.round(METS[place][intensity] * weightKg * (minutes / 60));
}
