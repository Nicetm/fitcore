import type { Sex } from './types';

/** Control de peso y medidas: cada 4 semanas, como quedó en el documento de FitCoach. */
const CHECK_EVERY_DAYS = 28;
const DAY_MS = 86_400_000;

/** Medidas en cm; solo el peso es obligatorio. */
export const BODY_MEASURE_LABELS = {
  neckCm: 'Cuello',
  shouldersCm: 'Hombros',
  chestCm: 'Pecho',
  backCm: 'Espalda',
  waistCm: 'Cintura',
  hipCm: 'Cadera',
  armLeftCm: 'Bíceps izq.',
  armRightCm: 'Bíceps der.',
  forearmLeftCm: 'Antebrazo izq.',
  forearmRightCm: 'Antebrazo der.',
  thighLeftCm: 'Muslo izq.',
  thighRightCm: 'Muslo der.',
  calfLeftCm: 'Gemelo izq.',
  calfRightCm: 'Gemelo der.',
} as const;

export type BodyMeasure = keyof typeof BODY_MEASURE_LABELS;

/** Valor típico de un adulto de cada sexo, para el ejemplo del campo y como punto de partida de los botones −/+. */
export const BODY_MEASURE_EXAMPLES: Record<Sex, Record<BodyMeasure, number>> = {
  hombre: {
    neckCm: 38,
    shouldersCm: 110,
    chestCm: 100,
    backCm: 40,
    waistCm: 85,
    hipCm: 98,
    armLeftCm: 33,
    armRightCm: 33,
    forearmLeftCm: 28,
    forearmRightCm: 28,
    thighLeftCm: 58,
    thighRightCm: 58,
    calfLeftCm: 38,
    calfRightCm: 38,
  },
  mujer: {
    neckCm: 33,
    shouldersCm: 100,
    chestCm: 92,
    backCm: 36,
    waistCm: 76,
    hipCm: 100,
    armLeftCm: 29,
    armRightCm: 29,
    forearmLeftCm: 24,
    forearmRightCm: 24,
    thighLeftCm: 56,
    thighRightCm: 56,
    calfLeftCm: 36,
    calfRightCm: 36,
  },
};

/** Peso típico de un adulto de cada sexo, para el ejemplo del campo. */
export const WEIGHT_EXAMPLES_KG: Record<Sex, number> = { hombre: 75, mujer: 62 };
export const HEIGHT_EXAMPLES_CM: Record<Sex, number> = { hombre: 175, mujer: 162 };

export const BODY_MEASURES = Object.keys(BODY_MEASURE_LABELS) as BodyMeasure[];

export interface BodyCheck extends Partial<Record<BodyMeasure, number>> {
  at: number;
  weightKg: number;
}

/** Controles de la más antiguo al más reciente. */
export function sortChecks(checks: BodyCheck[]): BodyCheck[] {
  return [...checks].sort((a, b) => a.at - b.at);
}

/** Cuándo toca el próximo control: 4 semanas después del último; sin controles, ya. */
export function nextCheckAt(checks: BodyCheck[], now: number): number {
  const last = sortChecks(checks).at(-1);
  return last ? last.at + CHECK_EVERY_DAYS * DAY_MS : now;
}

/** Peso del último control hasta `at`; sin controles hasta esa fecha, `undefined` (vale el peso del perfil). */
export function weightOn(checks: BodyCheck[], at: number): number | undefined {
  return sortChecks(checks.filter((check) => check.at <= at)).at(-1)?.weightKg;
}

/** Junta los controles de dos lados (teléfono y respaldo) sin repetir los del mismo momento. */
export function mergeChecks(a: BodyCheck[], b: BodyCheck[]): BodyCheck[] {
  const byMoment = new Map([...a, ...b].map((check) => [check.at, check]));
  return sortChecks([...byMoment.values()]);
}
