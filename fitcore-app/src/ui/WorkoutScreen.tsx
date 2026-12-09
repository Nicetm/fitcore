import { useEffect, useState } from 'react';
import { findLastPerformance } from '../domain/history';
import { compareTrend, lastPerformed, nextPrescription, progressionReason, type Trend } from '../domain/progression';
import { hasAdjustableLoad } from '../domain/routine';
import { canSwapExercise, countSets, upcomingExercise, type SessionAction } from '../domain/session';
import type { Exercise, PainReport, Session, SessionExercise, SetTimer, WeightUnit } from '../domain/types';
import { CoverImage, exerciseImage } from './CoverImage';
import { formatClock, formatPrescription, formatWeight } from './format';
import { ExerciseDoneCard } from './ExerciseDoneCard';
import { ExerciseMenu } from './ExerciseMenu';
import { PROGRESSION_TEXT, ZONE_LABELS } from './labels';
import { RestBar } from './RestBar';
import { SetTable, type RunningSet } from './SetTable';
import { SetTimerBar } from './SetTimerBar';
import { useBack } from './useBack';

interface WorkoutScreenProps {
  session: Session;
  history: Session[];
  unit: WeightUnit;
  now: number;
  dispatch: (action: SessionAction) => void;
  onBack: () => void;
  alternativesFor: (exerciseIndex: number) => Exercise[];
  onReplace: (exerciseIndex: number, exercise: Exercise, permanent: boolean) => void;
  onPain: (exerciseIndex: number, report: PainReport) => void;
  onExclude: (exerciseIndex: number) => void;
  onSkip: (exerciseIndex: number) => void;
}

const TREND_VERBS: Record<Trend, string> = { up: 'sube a', same: 'repites', down: 'baja a' };

export function WorkoutScreen(props: WorkoutScreenProps) {
  const { session, history, unit, now, dispatch, onBack, alternativesFor, onReplace, onPain, onExclude, onSkip } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const exerciseIndex = session.currentExerciseIndex;
  const item = session.exercises[exerciseIndex];
  const { exercise } = item;
  const previous = findLastPerformance(history, exercise.id);
  const sets = countSets(session);
  const timer = session.setTimer;

  const exerciseDone = session.completedExerciseIndex === exerciseIndex;

  useBack(onBack);
  useEffect(() => window.scrollTo({ top: 0 }), [exerciseIndex]);

  const close = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="screen workout">
      <header className="workout-header">
        <button type="button" className="icon-button" aria-label="Volver al inicio" onClick={onBack}>
          ‹
        </button>
        <div className="workout-heading">
          <strong>{session.name}</strong>
          <span className="muted small">
            Ejercicio {exerciseIndex + 1} de {session.exercises.length}
          </span>
        </div>
        <span className="elapsed">{formatClock(now - session.startedAt)}</span>
      </header>

      <div className="segments">
        {session.exercises.map((entry, index) => {
          const done = entry.sets.filter((set) => set.done).length;
          return (
            <button
              key={entry.exercise.id}
              type="button"
              className={index === exerciseIndex ? 'segment is-current' : 'segment'}
              aria-label={`Ir a ${entry.exercise.name}`}
              onClick={() => dispatch({ type: 'select-exercise', exerciseIndex: index })}
            >
              <i style={{ width: `${(done / entry.sets.length) * 100}%` }} />
            </button>
          );
        })}
      </div>

      <div className="media">
        <CoverImage key={exercise.id} src={exerciseImage(exercise.id)} className="cover" />
      </div>

      <section className="exercise-info">
        <div className="exercise-heading">
          <h2 className="exercise-title">{exercise.name}</h2>
          {exercise.maxWeightKg !== undefined && <span className="chip">Tope {formatWeight(exercise.maxWeightKg, unit)}</span>}
          <button type="button" className="icon-button menu-button" aria-label="Opciones del ejercicio" onClick={() => setMenuOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="4" r="2" />
              <circle cx="10" cy="10" r="2" />
              <circle cx="10" cy="16" r="2" />
            </svg>
          </button>
        </div>
        {session.lowEnergy && (
          <p className="pain-note">Energía baja: hoy hacemos una serie menos y bajamos un poco el peso.</p>
        )}
        {session.removedForPain?.map(({ name, zone }) => (
          <p key={name} className="pain-note">
            Quitamos {name} de hoy: no hay una alternativa con tu equipo que no cargue {ZONE_LABELS[zone].toLowerCase()}.
          </p>
        ))}
        {item.replacedForPain && (
          <p className="pain-note">
            Reemplaza a {item.replacedForPain.name}: este ejercicio no carga {ZONE_LABELS[item.replacedForPain.zone].toLowerCase()}.
          </p>
        )}
        {item.mildPain && (
          <p className="pain-note">
            Molestia leve en {ZONE_LABELS[item.mildPain].toLowerCase()}: {lightenedLabel(exercise)}. Usa un rango sin dolor y detente si
            aumenta.
          </p>
        )}
        {previous && (
          <div className="exercise-meta">
            <LastTime previous={previous} unit={unit} />
            <ProgressionNote previous={previous} unit={unit} />
          </div>
        )}
      </section>

      <SetTable
        item={item}
        previous={previous}
        unit={unit}
        onUpdate={(setIndex, change) => dispatch({ type: 'update-set', exerciseIndex, setIndex, ...change })}
        running={timer?.exerciseIndex === exerciseIndex ? describeTimer(timer, now) : undefined}
        startedSetIndex={session.startedSet?.exerciseIndex === exerciseIndex ? session.startedSet.setIndex : undefined}
        onToggle={(setIndex) => dispatch({ type: 'toggle-set', exerciseIndex, setIndex, now: Date.now() })}
        onStartSet={(setIndex) => dispatch({ type: 'start-set', exerciseIndex, setIndex, now: Date.now() })}
        onStartTimer={(setIndex) => dispatch({ type: 'start-set-timer', exerciseIndex, setIndex, now: Date.now() })}
      />

      <div className="workout-footer">
        {exerciseDone && (
          <ExerciseDoneCard
            item={item}
            upcoming={upcomingExercise(session)}
            remainingSeconds={session.ratingEndsAt && Math.max(0, Math.ceil((session.ratingEndsAt - now) / 1000))}
            onRate={(feedback) => dispatch({ type: 'rate-exercise', exerciseIndex, feedback })}
            onAdvance={() => dispatch({ type: 'advance' })}
          />
        )}
        {sets.done === sets.total && (
          <button type="button" className="button button-primary button-block" onClick={() => dispatch({ type: 'finish', now: Date.now() })}>
            Terminar sesión
          </button>
        )}
        {timer && (
          <SetTimerBar
            timer={timer}
            exerciseName={session.exercises[timer.exerciseIndex].exercise.name}
            now={now}
            onStartNow={() => dispatch({ type: 'start-set-timer', ...timerTarget(timer), now: Date.now() })}
            onFinishNow={() => dispatch({ type: 'toggle-set', ...timerTarget(timer), now: Date.now() })}
          />
        )}
        {session.rest && (
          <RestBar
            rest={session.rest}
            now={now}
            onAdjust={(seconds) => dispatch({ type: 'adjust-rest', seconds, now: Date.now() })}
            onSkip={() => dispatch({ type: 'end-rest' })}
          />
        )}
      </div>

      {menuOpen && (
        <ExerciseMenu
          exercise={exercise}
          started={!canSwapExercise(item)}
          alternatives={alternativesFor(exerciseIndex)}
          onClose={() => setMenuOpen(false)}
          onReplace={(replacement, permanent) => close(() => onReplace(exerciseIndex, replacement, permanent))}
          onPain={(report) => close(() => onPain(exerciseIndex, report))}
          onExclude={() => close(() => onExclude(exerciseIndex))}
          onSkip={() => close(() => onSkip(exerciseIndex))}
        />
      )}
    </div>
  );
}

function timerTarget({ exerciseIndex, setIndex }: SetTimer) {
  return { exerciseIndex, setIndex };
}

function describeTimer(timer: SetTimer, now: number): RunningSet {
  const preparing = now < timer.workStartsAt;
  const target = preparing ? timer.workStartsAt : timer.endsAt;
  return {
    setIndex: timer.setIndex,
    phase: preparing ? 'prepare' : 'work',
    remainingSeconds: Math.max(0, Math.ceil((target - now) / 1000)),
  };
}

function LastTime({ previous, unit }: { previous: SessionExercise; unit: WeightUnit }) {
  const performed = lastPerformed(previous);
  if (!performed) return null;
  const count = previous.sets.filter((set) => set.done).length;
  return (
    <span className="muted small">
      Última vez: {count} series · {formatPrescription(previous.exercise.measurement, performed, unit)}
    </span>
  );
}

/** Explica en qué se basó la prescripción de hoy: «Completaste todas las series: hoy sube a 8 kg × 11». */
function ProgressionNote({ previous, unit }: { previous: SessionExercise; unit: WeightUnit }) {
  const performed = lastPerformed(previous);
  const next = nextPrescription(previous, previous.feedback);
  if (!performed || !next) return null;
  const reason = PROGRESSION_TEXT[progressionReason(previous, previous.feedback)];
  const target = formatPrescription(previous.exercise.measurement, next, unit);
  return (
    <span className="muted small">
      {reason.charAt(0).toUpperCase() + reason.slice(1)}: hoy {TREND_VERBS[compareTrend(performed, next)]} {target}.
    </span>
  );
}

function lightenedLabel(exercise: Exercise): string {
  if (hasAdjustableLoad(exercise)) return 'bajamos el peso';
  return exercise.measurement === 'time' ? 'bajamos el tiempo' : 'bajamos las repeticiones';
}
