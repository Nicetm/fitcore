import { weekdayOf, type Weekday } from '@fitcore/shared/plan';
import { isSameDay, sessionsInWeekOf } from './history';
import { nextRoutine } from './routine';
import type { PlanPlace, PlanRoutine, Session, TrainingPlan, TrainingSetup } from './types';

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

function routinesOn(plan: TrainingPlan, weekday: Weekday): PlanRoutine[] {
  return plan.routines.filter((routine) => routine.days.includes(weekday));
}

/** Rutinas de todos los planes (gimnasio y casa) asignadas al día de la semana de `day`, con su lugar. */
export function routinesPlannedOn(setup: TrainingSetup, day: Date): { routine: PlanRoutine; place: PlanPlace }[] {
  const weekday = weekdayOf(day);
  return setup.plans.flatMap((plan) => routinesOn(plan, weekday).map((routine) => ({ routine, place: plan.place })));
}

function startOfDay(timestamp: number): Date {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Días distintos de la semana que tienen rutinas: la meta semanal del plan. */
export function scheduledDaysPerWeek(plan: TrainingPlan): number {
  return new Set(plan.routines.flatMap((routine) => routine.days)).size;
}

/** Próximo día (desde mañana) con rutinas asignadas. */
export function nextScheduledDay(plan: TrainingPlan, timestamp: number): Upcoming | undefined {
  const today = startOfDay(timestamp);
  for (let offset = 1; offset <= DAYS_PER_WEEK; offset += 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const routines = routinesOn(plan, weekdayOf(day));
    if (routines.length > 0) return { day, routines };
  }
  return undefined;
}

/** `chosen`: rutina que el usuario eligió hacer hoy en lugar de la asignada (FitCoach); cuenta como la del día. */
export function dayStatus(plan: TrainingPlan, history: Session[], timestamp: number, chosen?: PlanRoutine): DayStatus {
  if (!chosen && !isScheduled(plan)) return { kind: 'routine', routine: nextRoutine(plan, history) };

  const today = startOfDay(timestamp);
  const scheduled = chosen ? [chosen] : routinesOn(plan, weekdayOf(today));
  if (scheduled.length === 0) return { kind: 'rest', next: nextScheduledDay(plan, timestamp) };

  const doneToday = history.filter((session) => session.placeId === plan.place && isSameDay(today, session.startedAt));
  const doneIds = new Set(doneToday.map((session) => session.workoutId));
  const pending = scheduled.find((routine) => !doneIds.has(String(routine.id)));
  if (!pending) return { kind: 'done', sessions: doneToday, next: nextScheduledDay(plan, timestamp) };
  return { kind: 'routine', routine: pending, index: scheduled.indexOf(pending) + 1, total: scheduled.length };
}

/** Días distintos con al menos una sesión en la semana de `timestamp`. */
export function trainingDaysInWeek(history: Session[], timestamp: number): number {
  return new Set(sessionsInWeekOf(history, timestamp).map((session) => startOfDay(session.startedAt).getTime())).size;
}
