import { bestSet } from './strength';
import type { Exercise, Session, SessionExercise } from './types';

/** La mejor serie de un ejercicio en una sesión. `score` compara sesiones: 1RM estimado con carga; si no, reps o segundos. */
export interface ExerciseMark {
  at: number;
  weightKg: number;
  value: number;
  score: number;
}

export interface ExerciseProgress {
  exercise: Exercise;
  /** Una marca por sesión en que hizo al menos una serie, de la más antigua a la más reciente. */
  marks: ExerciseMark[];
  /** La mejor marca de todas. */
  best: ExerciseMark;
}

function markOf(item: SessionExercise, at: number): ExerciseMark | undefined {
  const loaded = bestSet(item);
  if (loaded) return { at, weightKg: loaded.weightKg, value: loaded.value, score: loaded.oneRepMaxKg };
  const done = item.sets.filter((set) => set.done);
  if (done.length === 0) return undefined;
  const top = done.reduce((best, set) => (set.value > best.value ? set : best));
  return { at, weightKg: top.weightKg, value: top.value, score: top.value };
}

/** Avance de cada ejercicio entrenado, primero el hecho más recientemente. */
export function exerciseProgress(history: Session[]): ExerciseProgress[] {
  const byExercise = new Map<string, { exercise: Exercise; marks: ExerciseMark[] }>();
  for (const session of [...history].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const item of session.exercises) {
      const mark = markOf(item, session.startedAt);
      if (!mark) continue;
      const entry = byExercise.get(item.exercise.id) ?? { exercise: item.exercise, marks: [] };
      entry.marks.push(mark);
      byExercise.set(item.exercise.id, entry);
    }
  }
  return [...byExercise.values()]
    .map(({ exercise, marks }) => ({ exercise, marks, best: marks.reduce((best, mark) => (mark.score > best.score ? mark : best)) }))
    .sort((a, b) => b.marks[b.marks.length - 1].at - a.marks[a.marks.length - 1].at);
}
