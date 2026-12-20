import { PLACE_LABELS, weekdayOf } from '@fitcore/shared/plan';
import { isSameDay } from '../domain/history';
import { activeDuration, countSets, sessionVolumeKg } from '../domain/session';
import type { PlanPlace, PlanRoutine, Session, SessionExercise, TrainingSetup, WeightUnit } from '../domain/types';
import { formatClock, formatLongDate, formatPrescription, formatVolume } from './format';
import { Sheet } from './Sheet';

/** Rutinas del plan (de cualquier lugar) asignadas al día de la semana de `day`. */
export function routinesPlannedOn(setup: TrainingSetup, day: Date): { routine: PlanRoutine; place: PlanPlace }[] {
  const weekday = weekdayOf(day);
  return setup.plans.flatMap(({ place, routines }) => routines.filter((routine) => routine.days.includes(weekday)).map((routine) => ({ routine, place })));
}

interface DayDetailSheetProps {
  day: Date;
  now: number;
  history: Session[];
  setup: TrainingSetup;
  unit: WeightUnit;
  onClose: () => void;
}

/** Lo entrenado un día de la semana (rutina, lugar, tiempo y series de cada ejercicio) o lo que tenía o tiene planificado. */
export function DayDetailSheet({ day, now, history, setup, unit, onClose }: DayDetailSheetProps) {
  const sessions = history.filter((session) => isSameDay(day, session.startedAt));
  const planned = routinesPlannedOn(setup, day);
  const plannedNames = planned.map(({ routine, place }) => `${routine.name} (${PLACE_LABELS[place].toLowerCase()})`).join(' y ');

  return (
    <Sheet title={formatLongDate(day.getTime())} onClose={onClose}>
      {sessions.length > 0 ? (
        sessions.map((session) => <SessionDetail key={session.id} session={session} unit={unit} />)
      ) : (
        <p className="muted small">{emptyDayText(day, now, plannedNames)}</p>
      )}
    </Sheet>
  );
}

function emptyDayText(day: Date, now: number, plannedNames: string): string {
  if (plannedNames === '') return 'Día de descanso.';
  if (isSameDay(day, now)) return `Hoy te toca ${plannedNames}.`;
  if (day.getTime() > now) return `Te toca ${plannedNames}.`;
  return `Tenías ${plannedNames}. Ese día no entrenaste.`;
}

function SessionDetail({ session, unit }: { session: Session; unit: WeightUnit }) {
  const sets = countSets(session);
  return (
    <section className="day-session">
      <div className="row-stack">
        <span className="item-text">{session.name}</span>
        <span className="muted small">
          {PLACE_LABELS[session.placeId]} · {formatClock(activeDuration(session, session.finishedAt ?? session.startedAt))} · {sets.done}/{sets.total} series ·{' '}
          {formatVolume(sessionVolumeKg(session), unit)} {unit}
        </span>
      </div>
      <ul className="info-list">
        {session.exercises.map((item) => (
          <li key={item.slotId} className="day-exercise">
            <span className="item-text">{item.exercise.name}</span>
            <span className="muted small">{describeDone(item, unit)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «3 series · 20 kg × 8» si todas fueron iguales; si no, cada serie: «20 kg × 8 · 20 kg × 8 · 20 kg × 6». */
function describeDone({ exercise, sets }: SessionExercise, unit: WeightUnit): string {
  const done = sets.filter((set) => set.done).map((set) => formatPrescription(exercise.measurement, set, unit));
  if (done.length === 0) return 'No lo hiciste';
  const label = done.length === 1 ? '1 serie' : `${done.length} series`;
  return new Set(done).size === 1 ? `${label} · ${done[0]}` : `${label} · ${done.join(' · ')}`;
}
