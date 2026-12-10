import type { ProgressionReason } from '../domain/progression';
import type { Energy, Severity } from '../domain/types';

export { EQUIPMENT_LABELS, ZONE_LABELS, ZONES } from '@fitcore/shared/catalog';

/** Intensidad de una molestia y qué hace la app con ella, en el mismo texto del botón. */
export const SEVERITY_OPTIONS: { value: Severity; label: string }[] = [
  { value: 'mild', label: 'Leve · menos carga' },
  { value: 'strong', label: 'Fuerte · otro ejercicio' },
];

export const ENERGY_OPTIONS: { value: Energy; label: string }[] = [
  { value: 'low', label: 'Baja' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Alta' },
];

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
