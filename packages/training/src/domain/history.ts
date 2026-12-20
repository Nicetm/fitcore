import type { Session, SessionExercise } from './types';

const DAYS_PER_WEEK = 7;

/**
 * Última vez que se hizo el ejercicio, en sesiones desde `since` (marca de tiempo).
 * `history` está ordenado cronológicamente (más antigua primero).
 */
export function findLastPerformance(history: Session[], exerciseId: string, since = 0): SessionExercise | undefined {
  for (let index = history.length - 1; index >= 0 && history[index].startedAt >= since; index -= 1) {
    const item = history[index].exercises.find(
      (candidate) => candidate.exercise.id === exerciseId && candidate.sets.some((set) => set.done),
    );
    if (item) return item;
  }
  return undefined;
}

export function startOfWeek(timestamp: number): Date {
  const date = new Date(timestamp);
  const daysSinceMonday = (date.getDay() + 6) % DAYS_PER_WEEK;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday);
}

export function weekDays(timestamp: number): Date[] {
  const monday = startOfWeek(timestamp);
  return Array.from({ length: DAYS_PER_WEEK }, (_, offset) => addDays(monday, offset));
}

export function sessionsInWeekOf(history: Session[], timestamp: number): Session[] {
  const start = startOfWeek(timestamp);
  const end = addDays(start, DAYS_PER_WEEK);
  return history.filter((session) => session.startedAt >= start.getTime() && session.startedAt < end.getTime());
}

/** Semanas consecutivas con al menos una sesión, contando la semana actual solo si ya tiene sesiones. */
export function weekStreak(history: Session[], timestamp: number): number {
  let week = startOfWeek(timestamp);
  if (sessionsInWeekOf(history, week.getTime()).length === 0) week = addDays(week, -DAYS_PER_WEEK);

  let streak = 0;
  while (sessionsInWeekOf(history, week.getTime()).length > 0) {
    streak += 1;
    week = addDays(week, -DAYS_PER_WEEK);
  }
  return streak;
}

export function isSameDay(date: Date, timestamp: number): boolean {
  const other = new Date(timestamp);
  return (
    date.getFullYear() === other.getFullYear() && date.getMonth() === other.getMonth() && date.getDate() === other.getDate()
  );
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
