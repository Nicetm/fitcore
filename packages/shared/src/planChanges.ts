/**
 * Diferencias entre dos versiones de un plan, en lenguaje del cliente. La usa la web para el texto
 * de la notificación y la app para la hoja «Novedades en tu plan»; así ambas dicen lo mismo.
 */
import { getExercise } from './catalog';
import { describeWeekdays, type Weekday } from './plan';

export interface ComparableExercise {
  exerciseId: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  loadKg: number | null;
}

export interface ComparableRoutine {
  name: string;
  days: Weekday[];
  exercises: ComparableExercise[];
}

export type PlanChange =
  | { kind: 'routine-added'; routine: string }
  | { kind: 'routine-removed'; routine: string }
  | { kind: 'routine-days'; routine: string; days: Weekday[] }
  | { kind: 'exercise-added'; routine: string; exercise: string }
  | { kind: 'exercise-removed'; routine: string; exercise: string }
  | { kind: 'exercise-changed'; routine: string; exercise: string; details: string[] };

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });

function exerciseName(id: string): string {
  return getExercise(id)?.name ?? id;
}

function describeDifferences(before: ComparableExercise, after: ComparableExercise): string[] {
  const details: string[] = [];
  if (before.sets !== after.sets) details.push(`${after.sets} series (antes ${before.sets})`);
  if (before.repsMin !== after.repsMin || before.repsMax !== after.repsMax) {
    details.push(`${after.repsMin}–${after.repsMax} reps (antes ${before.repsMin}–${before.repsMax})`);
  }
  if ((before.loadKg ?? null) !== (after.loadKg ?? null) && after.loadKg !== null) {
    details.push(`${number.format(after.loadKg)} kg${before.loadKg === null ? '' : ` (antes ${number.format(before.loadKg)} kg)`}`);
  }
  if (before.restSeconds !== after.restSeconds) details.push(`descanso ${after.restSeconds} s (antes ${before.restSeconds} s)`);
  return details;
}

/** Las rutinas se emparejan por nombre y los ejercicios por identificador dentro de cada rutina. */
export function comparePlans(before: ComparableRoutine[], after: ComparableRoutine[]): PlanChange[] {
  const changes: PlanChange[] = [];
  const previous = new Map(before.map((routine) => [routine.name, routine]));
  const current = new Set(after.map((routine) => routine.name));

  for (const routine of after) {
    const old = previous.get(routine.name);
    if (!old) {
      changes.push({ kind: 'routine-added', routine: routine.name });
      continue;
    }
    if ([...old.days].sort().join() !== [...routine.days].sort().join() && routine.days.length > 0) {
      changes.push({ kind: 'routine-days', routine: routine.name, days: routine.days });
    }
    const oldExercises = new Map(old.exercises.map((item) => [item.exerciseId, item]));
    const newIds = new Set(routine.exercises.map((item) => item.exerciseId));
    for (const item of routine.exercises) {
      const was = oldExercises.get(item.exerciseId);
      if (!was) {
        changes.push({ kind: 'exercise-added', routine: routine.name, exercise: exerciseName(item.exerciseId) });
        continue;
      }
      const details = describeDifferences(was, item);
      if (details.length > 0) changes.push({ kind: 'exercise-changed', routine: routine.name, exercise: exerciseName(item.exerciseId), details });
    }
    for (const item of old.exercises) {
      if (!newIds.has(item.exerciseId)) changes.push({ kind: 'exercise-removed', routine: routine.name, exercise: exerciseName(item.exerciseId) });
    }
  }
  for (const routine of before) {
    if (!current.has(routine.name)) changes.push({ kind: 'routine-removed', routine: routine.name });
  }
  return changes;
}

export function describeChange(change: PlanChange): string {
  switch (change.kind) {
    case 'routine-added':
      return `Nueva rutina: ${change.routine}`;
    case 'routine-removed':
      return `Se quitó la rutina ${change.routine}`;
    case 'routine-days':
      return `${change.routine}: ahora ${describeWeekdays(change.days)}`;
    case 'exercise-added':
      return `${change.routine}: se agregó ${change.exercise}`;
    case 'exercise-removed':
      return `${change.routine}: se quitó ${change.exercise}`;
    case 'exercise-changed':
      return `${change.routine} · ${change.exercise}: ${change.details.join(', ')}`;
  }
}

/** Texto corto para la notificación: el primer cambio y cuántos más hay. */
export function summarizeChanges(changes: PlanChange[]): string {
  if (changes.length === 0) return 'Tu trainer revisó tu plan.';
  const [first, ...rest] = changes;
  const more = rest.length === 0 ? '' : rest.length === 1 ? ' y 1 cambio más' : ` y ${rest.length} cambios más`;
  return `${describeChange(first)}${more}.`;
}
