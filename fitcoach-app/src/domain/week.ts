import type { Activity, Discipline, Practice, Weekday } from './types';

const DAY_MS = 86_400_000;

function toDate(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Día de la semana (1 = lunes … 7 = domingo) de una fecha «AAAA-MM-DD». */
export function weekdayOfDay(isoDay: string): Weekday {
  const day = toDate(isoDay).getUTCDay();
  return (day === 0 ? 7 : day) as Weekday;
}

/** Los siete días, de lunes a domingo, de la semana de `isoDay`. */
export function weekOf(isoDay: string): string[] {
  const monday = toDate(isoDay).getTime() - (weekdayOfDay(isoDay) - 1) * DAY_MS;
  return Array.from({ length: 7 }, (_, index) => toIso(new Date(monday + index * DAY_MS)));
}

/** Deportes que le tocan un día según los días que eligió. */
export function plannedOn(practices: Practice[], isoDay: string): Discipline[] {
  const weekday = weekdayOfDay(isoDay);
  return practices.filter((practice) => practice.days.includes(weekday)).map((practice) => practice.discipline);
}

export function activitiesOn(activities: Activity[], isoDay: string): Activity[] {
  return activities.filter((activity) => activity.day === isoDay);
}

/** Sesiones planificadas en la semana (la meta) y cuántas de ellas ya hizo. */
export function weekProgress(practices: Practice[], activities: Activity[], week: string[]): { done: number; planned: number } {
  let planned = 0;
  let done = 0;
  for (const day of week) {
    const due = plannedOn(practices, day);
    planned += due.length;
    const doneToday = new Set(activitiesOn(activities, day).map((activity) => activity.discipline));
    done += due.filter((discipline) => doneToday.has(discipline)).length;
  }
  return { done, planned };
}
