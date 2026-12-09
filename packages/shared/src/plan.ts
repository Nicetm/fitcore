/** Lugares de entrenamiento y objetivos que registra el trainer (mismos valores que la base de datos). */

export type PlanPlace = 'gimnasio' | 'casa';

export const PLACE_LABELS: Record<PlanPlace, string> = { gimnasio: 'Gimnasio', casa: 'Casa' };

export type Goal = 'ganar_musculo' | 'bajar_grasa' | 'recomposicion' | 'fuerza' | 'salud';

export const GOAL_LABELS: Record<Goal, string> = {
  ganar_musculo: 'Ganar músculo',
  bajar_grasa: 'Bajar grasa',
  recomposicion: 'Recomposición',
  fuerza: 'Más fuerza',
  salud: 'Salud y bienestar',
};

/** Horas de entrenamiento entre evaluaciones si el trainer no indica otra cantidad. */
export const DEFAULT_REEVALUATION_HOURS = 20;
