import type { Exercise, Feedback, SessionExercise } from './types';

/** Sin valoración se asume «Justo»: con esfuerzo, sin llegar al fallo. */
export const DEFAULT_FEEDBACK: Feedback = 'moderate';

/** Repeticiones en reserva (RIR) que representa cada valoración; «No llegué» no completó lo programado. */
const RIR: Record<Feedback, number> = { 'very-easy': 4, easy: 3, moderate: 2, failure: 0, missed: -1 };

/** Repeticiones que se suman según el RIR: con 4+ se suman 2, con 3 se suma 1, más cerca del fallo se mantiene. */
function repsGain(rir: number): number {
  if (rir >= 4) return 2;
  return rir === 3 ? 1 : 0;
}

/** Al llegar al tope del rango con al menos 1 repetición en reserva, sube el peso y vuelve al mínimo. */
const MIN_RIR_TO_ADD_WEIGHT = 1;
/** «Muy fácil» (4+ en reserva): el peso se queda corto, sube aunque no se haya llegado al tope. */
const RIR_TO_ADD_WEIGHT_ANYWHERE = 4;
const SECONDS_PER_REP = 5;

export interface Prescription {
  weightKg: number;
  value: number;
}

export type Trend = 'up' | 'same' | 'down';

export function clampWeight(exercise: Exercise, weightKg: number): number {
  return Math.min(Math.max(weightKg, exercise.minWeightKg), exercise.maxWeightKg ?? Number.POSITIVE_INFINITY);
}

export function isAtMaxWeight(exercise: Exercise, weightKg: number): boolean {
  return exercise.maxWeightKg !== undefined && weightKg >= exercise.maxWeightKg;
}

/** Referencia de lo realizado: carga de la última serie y el menor valor logrado entre las series completadas. */
export function lastPerformed(item: SessionExercise): Prescription | undefined {
  const done = item.sets.filter((set) => set.done);
  const last = done.at(-1);
  if (!last) return undefined;
  return { weightKg: last.weightKg, value: Math.min(...done.map((set) => set.value)) };
}

/** Motivo del ajuste para la próxima sesión, para explicarlo al usuario. */
export type ProgressionReason = Feedback | 'reached-top' | 'at-max-weight' | 'incomplete' | 'reduced-today';

/**
 * Prescripción de la próxima sesión según lo realizado y la valoración del ejercicio (sección 3).
 * Un ejercicio aliviado hoy (molestia o energía baja) no progresa ni retrocede: vuelve a lo planificado.
 */
export function nextPrescription(item: SessionExercise, feedback: Feedback | undefined): Prescription | undefined {
  const performed = lastPerformed(item);
  if (!performed) return undefined;
  if (item.normal) return item.normal;

  const completedAll = item.sets.every((set) => set.done);
  return item.exercise.measurement === 'load'
    ? nextLoad(item.exercise, performed, feedback, completedAll)
    : nextVolume(item.exercise, performed, feedback, completedAll);
}

export function progressionReason(item: SessionExercise, feedback: Feedback | undefined): ProgressionReason {
  const performed = lastPerformed(item);
  const effort = feedback ?? DEFAULT_FEEDBACK;
  if (item.normal) return 'reduced-today';
  if (!performed || !item.sets.every((set) => set.done)) return 'incomplete';
  if (effort !== 'missed' && addsWeight(item.exercise, performed, effort)) {
    if (isAtMaxWeight(item.exercise, performed.weightKg)) return 'at-max-weight';
    return performed.value >= item.exercise.target.max ? 'reached-top' : effort;
  }
  return effort;
}

/** Sube el peso con «Muy fácil» en cualquier punto del rango, o al llegar al tope con reserva. */
function addsWeight(exercise: Exercise, performed: Prescription, effort: Feedback): boolean {
  if (exercise.measurement !== 'load') return false;
  const rir = RIR[effort];
  return rir >= RIR_TO_ADD_WEIGHT_ANYWHERE || (performed.value >= exercise.target.max && rir >= MIN_RIR_TO_ADD_WEIGHT);
}

export function compareTrend(previous: Prescription, next: Prescription): Trend {
  const difference = next.weightKg !== previous.weightKg ? next.weightKg - previous.weightKg : next.value - previous.value;
  if (difference === 0) return 'same';
  return difference > 0 ? 'up' : 'down';
}

/**
 * Doble progresión por RIR dentro del rango del ejercicio (p. ej. 8–12): con reserva suma repeticiones;
 * cerca del fallo mantiene; «No llegué» baja una. Sube `step` y vuelve al mínimo con «Muy fácil» o al
 * tope con reserva; bajo el mínimo baja `step`. En `maxWeight` sigue progresando en repeticiones.
 */
function nextLoad(exercise: Exercise, performed: Prescription, feedback: Feedback | undefined, completedAll: boolean): Prescription {
  const { target, stepKg } = exercise;
  const effort = feedback ?? DEFAULT_FEEDBACK;
  const reps = Math.max(performed.value, target.min);
  if (!completedAll) return { weightKg: performed.weightKg, value: reps };

  if (effort === 'missed') {
    const lowered = performed.value - 1;
    if (lowered >= target.min || performed.weightKg <= exercise.minWeightKg) {
      return { weightKg: performed.weightKg, value: Math.max(1, lowered) };
    }
    return { weightKg: clampWeight(exercise, performed.weightKg - stepKg), value: target.min };
  }

  const gain = repsGain(RIR[effort]);
  if (addsWeight(exercise, performed, effort)) {
    if (!isAtMaxWeight(exercise, performed.weightKg)) return { weightKg: clampWeight(exercise, performed.weightKg + stepKg), value: target.min };
    return { weightKg: performed.weightKg, value: performed.value + gain };
  }
  return { weightKg: performed.weightKg, value: Math.min(reps + gain, target.max) };
}

/** Peso corporal o tiempo: misma regla por RIR; en segundos cada repetición equivale a 5 s. */
function nextVolume(exercise: Exercise, performed: Prescription, feedback: Feedback | undefined, completedAll: boolean): Prescription {
  const unit = exercise.measurement === 'time' ? SECONDS_PER_REP : 1;
  const effort = feedback ?? DEFAULT_FEEDBACK;
  if (!completedAll) return { weightKg: 0, value: performed.value };
  if (effort === 'missed') return { weightKg: 0, value: Math.max(unit, performed.value - unit) };
  return { weightKg: 0, value: performed.value + repsGain(RIR[effort]) * unit };
}
