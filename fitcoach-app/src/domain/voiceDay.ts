import { estimateMinutes, type Plan } from '@fitcore/training/domain/routine';
import { trainingDaysInWeek, type DayStatus } from '@fitcore/training/domain/schedule';
import type { Session } from '@fitcore/training/domain/types';
import { formatNextDay } from '@fitcore/training/ui/format';
import { joinNames } from '@fitcore/training/ui/NextVisit';
import { spentOn } from './energy';
import { waterGoalMl } from './health';
import { glassesLeft } from './reminders';
import type { ActivityLog, Profile } from './types';
import type { DayInfo } from './voice';

interface DayInfoInput {
  profile: Profile;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
  now: number;
  /** Qué toca hoy; no se sabe mientras no hay plan. */
  day: DayStatus | undefined;
  plan: Plan | undefined;
  session: Session | undefined;
  history: Session[];
  weeklyTarget: number | null;
  asksDayCheck: boolean;
  waterMl: number;
  /** Cómo fue cada día elegido en Salud, para el gasto de hoy. */
  activity: ActivityLog;
}

/** Lo del día que el coach cuenta fuera de la sesión: lo mismo que muestran Entrenamiento, Estadísticas y Salud. */
export function buildDayInfo({ profile, today, now, day, plan, session, history, weeklyTarget, asksDayCheck, waterMl, activity }: DayInfoInput): DayInfo {
  const goalMl = waterGoalMl(profile);
  const goal = glassesLeft(goalMl, 0);
  const next = day && day.kind !== 'routine' ? day.next : undefined;
  return {
    today:
      day?.kind === 'routine' && plan
        ? { kind: 'routine', name: plan.routine.name, exercises: plan.exercises.length, minutes: estimateMinutes(plan.exercises) }
        : {
            kind: day?.kind === 'done' ? 'done' : 'rest',
            next: next && { when: formatNextDay(next.day, now), names: joinNames(next.routines.map((routine) => routine.name)) },
          },
    inProgress: session && session.finishedAt === undefined ? session.name : undefined,
    asksDayCheck,
    week: { days: trainingDaysInWeek(history, now), target: weeklyTarget },
    kcal: spentOn(profile, activity, today, history, session, now),
    water: { glasses: goal - glassesLeft(goalMl, waterMl), goal },
  };
}
