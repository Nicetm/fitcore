import type { Discipline, Intensity } from './types';

export const DISCIPLINES: Discipline[] = ['gimnasio', 'pilates', 'crossfit', 'ciclismo', 'aerobox', 'baile'];

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  gimnasio: 'Gimnasio',
  pilates: 'Pilates',
  crossfit: 'Crossfit',
  ciclismo: 'Ciclismo',
  aerobox: 'Aerobox',
  baile: 'Baile entretenido',
};

export const INTENSITIES: Intensity[] = ['suave', 'moderada', 'intensa'];

export const INTENSITY_LABELS: Record<Intensity, string> = { suave: 'Suave', moderada: 'Moderada', intensa: 'Intensa' };

/**
 * Gasto de cada actividad en MET (múltiplos del gasto en reposo), aproximados a partir del Compendio de Actividades
 * Físicas (Ainsworth et al.): pesas, pilates, entrenamiento en circuito, bicicleta fija, kickboxing y baile aeróbico.
 */
const METS: Record<Discipline, Record<Intensity, number>> = {
  gimnasio: { suave: 3.5, moderada: 5, intensa: 6 },
  pilates: { suave: 2.5, moderada: 3, intensa: 4 },
  crossfit: { suave: 4.3, moderada: 6, intensa: 8 },
  ciclismo: { suave: 3.5, moderada: 6.8, intensa: 8.8 },
  aerobox: { suave: 5.5, moderada: 7.3, intensa: 9 },
  baile: { suave: 5, moderada: 6.5, intensa: 7.3 },
};

/** Calorías estimadas de una actividad: MET × peso (kg) × horas. */
export function activityKcal(discipline: Discipline, intensity: Intensity, minutes: number, weightKg: number): number {
  return Math.round(METS[discipline][intensity] * weightKg * (minutes / 60));
}
