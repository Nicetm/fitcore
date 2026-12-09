import type { Session, SessionExercise } from './types';

const MAX_REPS_FOR_ESTIMATE = 12;

export interface BestSet {
  weightKg: number;
  value: number;
  oneRepMaxKg: number;
}

export interface PersonalRecord {
  exerciseId: string;
  name: string;
  set: BestSet;
}

/** Fórmula de Epley (sección 3.4); solo aplica con carga externa y entre 1 y 12 repeticiones. */
export function estimateOneRepMax(weightKg: number, reps: number): number | undefined {
  if (weightKg <= 0 || reps < 1 || reps > MAX_REPS_FOR_ESTIMATE) return undefined;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export function bestSet(item: SessionExercise): BestSet | undefined {
  if (item.exercise.measurement !== 'load') return undefined;

  return item.sets.reduce<BestSet | undefined>((best, set) => {
    const oneRepMaxKg = set.done ? estimateOneRepMax(set.weightKg, set.value) : undefined;
    if (oneRepMaxKg === undefined || (best && best.oneRepMaxKg >= oneRepMaxKg)) return best;
    return { weightKg: set.weightKg, value: set.value, oneRepMaxKg };
  }, undefined);
}

/** Mejor 1RM estimado por sesión, en orden cronológico. */
export function oneRepMaxHistory(history: Session[], exerciseId: string): number[] {
  return history.flatMap((session) => {
    const item = session.exercises.find((candidate) => candidate.exercise.id === exerciseId);
    const best = item && bestSet(item);
    return best ? [best.oneRepMaxKg] : [];
  });
}

/** Un récord requiere superar una marca previa registrada del mismo ejercicio. */
export function findPersonalRecords(session: Session, history: Session[]): PersonalRecord[] {
  return session.exercises.flatMap((item) => {
    const best = bestSet(item);
    const previous = oneRepMaxHistory(history, item.exercise.id);
    if (!best || previous.length === 0 || best.oneRepMaxKg <= Math.max(...previous)) return [];
    return [{ exerciseId: item.exercise.id, name: item.exercise.name, set: best }];
  });
}
