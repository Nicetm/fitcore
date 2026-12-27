import type { ProgressionReason } from '../domain/progression';
import type { Energy, Feedback, Severity } from '../domain/types';

export { EQUIPMENT_LABELS, ZONE_LABELS, ZONES } from '@fitcore/shared/catalog';

/** Intensidad de una molestia y qué hace la app con los ejercicios de hoy en cada caso. */
export const SEVERITY_OPTIONS: { value: Severity; label: string; effect: string }[] = [
  { value: 'mild', label: 'Leve', effect: 'Molesta, pero puedes entrenar: bajamos el peso en los ejercicios que exigen esa zona.' },
  { value: 'strong', label: 'Fuerte', effect: 'Duele al moverla: cambiamos los ejercicios que la exigen por otros que no la usan.' },
];

export const ENERGY_OPTIONS: { value: Energy; label: string }[] = [
  { value: 'low', label: 'Baja' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Alta' },
];

/** Cómo calificó el ejercicio al terminarlo. */
export const FEEDBACK_LABELS: Record<Feedback, string> = {
  'very-easy': 'Muy fácil',
  easy: 'Fácil',
  moderate: 'Justo',
  failure: 'Al fallo',
  missed: 'No llegué',
};

export const PROGRESSION_TEXT: Record<ProgressionReason, string> = {
  'very-easy': 'marcaste «Muy fácil»',
  easy: 'marcaste «Fácil»',
  moderate: 'marcaste «Justo»',
  failure: 'llegaste al fallo',
  missed: 'marcaste «No llegué»',
  'reached-top': 'llegaste al máximo de repeticiones con margen',
  'at-max-weight': 'estás en el peso máximo',
  incomplete: 'no completaste todas las series',
  'reduced-today': 'la sesión fue más suave por molestia o energía',
};
