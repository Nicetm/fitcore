import type { Exercise, WeightUnit } from './types';

const KG_PER_LB = 0.45359237;

export function toDisplayWeight(weightKg: number, unit: WeightUnit): number {
  return unit === 'kg' ? Math.round(weightKg * 100) / 100 : Math.round((weightKg / KG_PER_LB) * 2) / 2;
}

const LB_STEP = 5;

/** Incremento de los botones +/− en la unidad mostrada. */
export function displayWeightStep(exercise: Exercise, unit: WeightUnit): number {
  return unit === 'kg' ? exercise.stepKg : LB_STEP;
}

export function fromDisplayWeight(weight: number, unit: WeightUnit): number {
  return unit === 'kg' ? weight : weight * KG_PER_LB;
}
