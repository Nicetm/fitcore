import { PLACE_LABELS } from '@fitcore/shared/plan';
import { isSameDay } from '../domain/history';
import { routinesPlannedOn } from '../domain/schedule';
import { activeDuration, countSets, sessionVolumeKg } from '../domain/session';
import type { MovedDay, Session, SessionExercise, TrainingSetup, WeightUnit } from '../domain/types';
import { useState } from 'react';
import { ActionButton } from './ActionButton';
import { capitalize, formatClock, formatLongDate, formatPrescription, formatSetCount, formatVolume } from './format';
import { Sheet } from './Sheet';
import { useSessionKcal } from './calories';

interface DayDetailSheetProps {
  day: Date;
  now: number;
  history: Session[];
  setup: TrainingSetup;
  /** Días que se pasaron a otro, para saber qué toca cada día. */
  moved: MovedDay[];
  unit: WeightUnit;
  /** Días libres a los que se puede pasar lo de este día. */
  freeDays: Date[];
  /** Pasa las rutinas de este día a otro; sin esto no se ofrece «Cambiar día». */
  onMove?: (target: Date) => void;
  onClose: () => void;
}

/**
 * Lo entrenado un día de la semana (rutina, lugar, tiempo y series de cada ejercicio) o lo que tenía o tiene planificado.
 * Un día de hoy en adelante con rutinas y sin entrenar se puede pasar a otro día libre.
 */
export function DayDetailSheet({ day, now, history, setup, moved, unit, freeDays, onMove, onClose }: DayDetailSheetProps) {
  const [choosing, setChoosing] = useState(false);
  const sessions = history.filter((session) => isSameDay(day, session.startedAt));
  const planned = routinesPlannedOn(setup, day, moved);
  const plannedNames = planned.map(({ routine, place }) => `${routine.name} (${PLACE_LABELS[place].toLowerCase()})`).join(' y ');
  const canMove = onMove !== undefined && sessions.length === 0 && planned.length > 0 && (isSameDay(day, now) || day.getTime() > now);

  if (choosing && onMove) {
    return (
      <Sheet
        title="Cambiar el día"
        subtitle={
          freeDays.length > 0
            ? `Pasa ${plannedNames} a otro día sin rutina. Solo cambia esta vez: tu plan de las semanas siguientes sigue igual.`
            : 'No tienes días libres en los próximos días. Para cambiar tus días de entrenamiento de todas las semanas, ve a Perfil › Tu plan.'
        }
        onClose={() => setChoosing(false)}
        closeLabel="Volver"
      >
        <div className="menu-list">
          {freeDays.map((target) => (
            <button
              key={target.getTime()}
              type="button"
              className="menu-item"
              onClick={() => {
                onMove(target);
                onClose();
              }}
            >
              <strong>{capitalize(formatLongDate(target.getTime()))}</strong>
            </button>
          ))}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      title={formatLongDate(day.getTime())}
      onClose={onClose}
      action={canMove ? <ActionButton icon="calendar" label="Cambiar día" width="grow" onClick={() => setChoosing(true)} /> : undefined}
    >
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
  const kcal = useSessionKcal();
  return (
    <section className="day-session">
      <div className="row-stack">
        <span className="item-text">{session.name}</span>
        <span className="muted small">
          {PLACE_LABELS[session.placeId]} · {formatClock(activeDuration(session, session.finishedAt ?? session.startedAt))} · {sets.done}/{sets.total} series ·{' '}
          {formatVolume(sessionVolumeKg(session), unit)} {unit}
          {kcal && ` · ${kcal(session)} kcal`}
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
  const label = formatSetCount(done.length);
  return new Set(done).size === 1 ? `${label} · ${done[0]}` : `${label} · ${done.join(' · ')}`;
}
