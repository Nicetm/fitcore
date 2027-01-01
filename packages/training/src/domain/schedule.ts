import { weekdayOf, type Weekday } from '@fitcore/shared/plan';
import { isSameDay, sessionsInWeekOf } from './history';
import { nextRoutine } from './routine';
import type { MovedDay, PlanPlace, PlanRoutine, Session, TrainingPlan, TrainingSetup } from './types';

const DAYS_PER_WEEK = 7;

/** Próximo día con rutinas asignadas y cuáles son, en el orden del plan. */
export interface Upcoming {
  day: Date;
  routines: PlanRoutine[];
}

/**
 * Qué toca hoy según los días que asignó el trainer:
 * - `routine`: la siguiente rutina pendiente del día (`index` de `total`; sin días asignados, la rotación).
 * - `done`: ya hizo todas las rutinas del día.
 * - `rest`: hoy no tiene rutinas.
 */
export type DayStatus =
  | { kind: 'routine'; routine: PlanRoutine; index?: number; total?: number }
  | { kind: 'done'; sessions: Session[]; next?: Upcoming }
  | { kind: 'rest'; next?: Upcoming };

/** Planes anteriores a la asignación de días: sin días, las rutinas se rotan como antes. */
export function isScheduled(plan: TrainingPlan): boolean {
  return plan.routines.some((routine) => routine.days.length > 0);
}

function routinesOn(plan: TrainingPlan, weekday: Weekday | undefined): PlanRoutine[] {
  return weekday === undefined ? [] : plan.routines.filter((routine) => routine.days.includes(weekday));
}

/**
 * Día de la semana cuyas rutinas se hacen en `day`: el suyo, el del día que se pasó a este, o ninguno si las suyas se
 * pasaron a otro día. Un día pasado a otro que a su vez recibió uno anterior sigue esa cadena hasta el original.
 */
function plannedWeekday(day: Date, moved: MovedDay[]): Weekday | undefined {
  if (moved.some(({ from }) => isSameDay(day, from))) return undefined;
  const into = moved.find(({ to }) => isSameDay(day, to));
  return into ? plannedWeekday(new Date(into.from), moved.filter((move) => move !== into)) : weekdayOf(day);
}

/** Rutinas de todos los planes (gimnasio y casa) asignadas a `day`, con su lugar, contando los días pasados a otro. */
export function routinesPlannedOn(setup: TrainingSetup, day: Date, moved: MovedDay[] = []): { routine: PlanRoutine; place: PlanPlace }[] {
  const weekday = plannedWeekday(day, moved);
  return setup.plans.flatMap((plan) => routinesOn(plan, weekday).map((routine) => ({ routine, place: plan.place })));
}

export function startOfDay(timestamp: number): Date {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Cuántos días después de hoy se ofrecen al pasar un día a otro. */
const MOVE_DAYS_AHEAD = 6;

/** Días libres (sin rutinas) desde hoy hasta 6 días después, a los que se puede pasar lo de otro día. */
export function freeDaysToMove(setup: TrainingSetup, timestamp: number, moved: MovedDay[]): Date[] {
  const today = startOfDay(timestamp);
  return Array.from({ length: MOVE_DAYS_AHEAD + 1 }, (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + index)).filter(
    (day) => routinesPlannedOn(setup, day, moved).length === 0,
  );
}

/**
 * Pasa las rutinas de `from` a `target`. Si `from` ya tenía las de otro día, la cadena se mantiene; solo se conservan
 * los cambios cuyo día nuevo aún no llegó, para que la lista no crezca.
 */
export function moveDay(moved: MovedDay[], timestamp: number, from: Date, target: Date): MovedDay[] {
  const today = startOfDay(timestamp);
  return [...moved.filter(({ to }) => to >= today.getTime()), { from: from.getTime(), to: target.getTime() }];
}

/** Días distintos de la semana que tienen rutinas: la meta semanal del plan. */
export function scheduledDaysPerWeek(plan: TrainingPlan): number {
  return new Set(plan.routines.flatMap((routine) => routine.days)).size;
}

/** Próximo día (desde mañana) con rutinas asignadas. */
function nextScheduledDay(plan: TrainingPlan, timestamp: number, moved: MovedDay[]): Upcoming | undefined {
  const today = startOfDay(timestamp);
  for (let offset = 1; offset <= DAYS_PER_WEEK; offset += 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const routines = routinesOn(plan, plannedWeekday(day, moved));
    if (routines.length > 0) return { day, routines };
  }
  return undefined;
}

/**
 * `chosen`: rutina que el usuario eligió hacer hoy en lugar de la asignada (FitCoach); cuenta como la del día.
 * `moved`: días que pasó a otro; hoy toca lo del día que se pasó a hoy, o nada si el suyo se pasó a otro.
 */
export function dayStatus(plan: TrainingPlan, history: Session[], timestamp: number, chosen?: PlanRoutine, moved: MovedDay[] = []): DayStatus {
  if (!chosen && !isScheduled(plan)) return { kind: 'routine', routine: nextRoutine(plan, history) };

  const today = startOfDay(timestamp);
  const scheduled = chosen ? [chosen] : routinesOn(plan, plannedWeekday(today, moved));
  if (scheduled.length === 0) return { kind: 'rest', next: nextScheduledDay(plan, timestamp, moved) };

  const doneToday = history.filter((session) => session.placeId === plan.place && isSameDay(today, session.startedAt));
  const doneIds = new Set(doneToday.map((session) => session.workoutId));
  const pending = scheduled.find((routine) => !doneIds.has(String(routine.id)));
  if (!pending) return { kind: 'done', sessions: doneToday, next: nextScheduledDay(plan, timestamp, moved) };
  return { kind: 'routine', routine: pending, index: scheduled.indexOf(pending) + 1, total: scheduled.length };
}

/** Días distintos con al menos una sesión en la semana de `timestamp`. */
export function trainingDaysInWeek(history: Session[], timestamp: number): number {
  return new Set(sessionsInWeekOf(history, timestamp).map((session) => startOfDay(session.startedAt).getTime())).size;
}
