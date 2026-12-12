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

/** Día de la semana de una rutina: 1 = lunes … 7 = domingo (como en la base de datos). */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Dos letras: con una sola, martes y miércoles quedaban ambos «M». */
export const WEEKDAY_SHORT: Record<Weekday, string> = { 1: 'Lu', 2: 'Ma', 3: 'Mi', 4: 'Ju', 5: 'Vi', 6: 'Sá', 7: 'Do' };

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábado',
  7: 'domingo',
};

/** Día de la semana de una fecha local. */
export function weekdayOf(date: Date): Weekday {
  return (((date.getDay() + 6) % 7) + 1) as Weekday;
}

/** «lunes, miércoles y viernes». */
export function describeWeekdays(days: Weekday[]): string {
  const names = [...days].sort((a, b) => a - b).map((day) => WEEKDAY_LABELS[day]);
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** Horas de entrenamiento entre evaluaciones si el trainer no indica otra cantidad. */
export const DEFAULT_REEVALUATION_HOURS = 20;
