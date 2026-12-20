import { sessionsInWeekOf, weekStreak } from '../domain/history';
import { trainingDaysInWeek } from '../domain/schedule';
import { sessionVolumeKg } from '../domain/session';
import type { Session, WeightUnit } from '../domain/types';
import { formatVolume } from './format';
import { Stat } from './Stat';

interface WeekStatsProps {
  history: Session[];
  now: number;
  /** Días por semana: los del plan o, sin días asignados, los acordados en la evaluación. */
  weeklyTarget: number | null;
  unit: WeightUnit;
}

/** Racha, días entrenados y volumen de la semana en curso. */
export function WeekStats({ history, now, weeklyTarget, unit }: WeekStatsProps) {
  const weekVolume = sessionsInWeekOf(history, now).reduce((total, session) => total + sessionVolumeKg(session), 0);
  return (
    <div className="stats">
      <Stat icon="flame" value={weekStreak(history, now)} label="racha semanal" />
      <Stat icon="calendar" value={`${trainingDaysInWeek(history, now)}${weeklyTarget === null ? '' : `/${weeklyTarget}`}`} label="días esta semana" />
      <Stat icon="dumbbell" value={formatVolume(weekVolume, unit)} label={`${unit} esta semana`} />
    </div>
  );
}
