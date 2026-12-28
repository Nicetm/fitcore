import { useEffect, useState, type ReactNode } from 'react';
import { findLastPerformance } from '../domain/history';
import { compareTrend, lastPerformed, nextPrescription, progressionReason, type Trend } from '../domain/progression';
import { hasAdjustableLoad } from '../domain/routine';
import { activeDuration, countSets, nextPendingSetIndex, sessionVolumeKg, startedSetElapsed, upcomingExercise, type SessionAction } from '../domain/session';
import type { Exercise, PainReport, Session, SessionExercise, SetTimer, WeightUnit } from '../domain/types';
import { formatClock, formatPrescription, formatVolume, formatWeight } from './format';
import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { ActionButton } from './ActionButton';
import { useCoachSeesChange, useHumanCoach } from './coach';
import { ExerciseDemoSheet } from './ExerciseDemoSheet';
import { ExerciseDoneCard } from './ExerciseDoneCard';
import { ExerciseMenu } from './ExerciseMenu';
import { Icon } from '@fitcore/brand/Icons';
import { ExerciseThumb } from './ExerciseThumb';
import { PROGRESSION_TEXT, ZONE_LABELS } from './labels';
import { RestBar } from './RestBar';
import { SetTable } from './SetTable';
import { SetTimerBar } from './SetTimerBar';
import { useBack } from './useBack';

interface WorkoutScreenProps {
  session: Session;
  history: Session[];
  unit: WeightUnit;
  now: number;
  dispatch: (action: SessionAction) => void;
  onBack: () => void;
  onPain: (exerciseIndex: number, reports: PainReport[]) => void;
  onSkip: (exerciseIndex: number) => void;
  /** Botón extra de la app que lo usa, junto a la pausa (p. ej. el control por voz de FitCoach). */
  headerAction?: ReactNode;
}

const TREND_VERBS: Record<Trend, string> = { up: 'sube a', same: 'repites', down: 'baja a' };

export function WorkoutScreen(props: WorkoutScreenProps) {
  const { session, history, unit, dispatch, onBack, onPain, onSkip, headerAction } = props;
  /** En pausa los cronómetros se muestran detenidos en el momento de la pausa. */
  const now = session.pausedAt ?? props.now;
  const paused = session.pausedAt !== undefined;
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const humanCoach = useHumanCoach();
  const coachSeesChange = useCoachSeesChange();
  const exerciseIndex = session.currentExerciseIndex;
  const item = session.exercises[exerciseIndex];
  const { exercise } = item;
  const mediaUrl = exerciseMediaUrl(exercise.id);
  const previous = findLastPerformance(history, exercise.id);
  const sets = countSets(session);
  const timer = session.setTimer;
  const pendingIndex = nextPendingSetIndex(item);
  const setRunning = session.startedSet?.exerciseIndex === exerciseIndex && session.startedSet.setIndex === pendingIndex;

  const exerciseDone = session.completedExerciseIndex === exerciseIndex;

  useBack(onBack);
  // Cuerpo con llaves: en Chromium reciente `scrollTo` devuelve una promesa, y React la tomaría como limpieza.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [exerciseIndex]);

  const close = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="screen workout">
      <header className="workout-header">
        <button type="button" className="icon-button" aria-label="Volver a Entrenamiento" onClick={onBack}>
          <Icon name="back" size="md" />
        </button>
        <div className="workout-heading">
          <strong className="item-text">{session.name}</strong>
          <span className="muted small">
            Ejercicio {exerciseIndex + 1} de {session.exercises.length}
          </span>
        </div>
        <div className="workout-header-actions">
          {headerAction}
          <button
            type="button"
            className="icon-button pause-button"
            aria-label={paused ? 'Reanudar sesión' : 'Pausar sesión'}
            onClick={() => dispatch({ type: paused ? 'resume' : 'pause', now: Date.now() })}
          >
            <Icon name={paused ? 'play' : 'pause'} size="md" />
          </button>
        </div>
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

      <section className="exercise-info">
        <div className="exercise-heading">
          {mediaUrl ? (
            <button type="button" className="demo-button" aria-label={`Ver cómo se hace ${exercise.name}`} onClick={() => setDemoOpen(true)}>
              <ExerciseThumb exerciseId={exercise.id} muscle={exercise.muscle} size="lg" />
              <span className="demo-badge" aria-hidden="true">
                <Icon name="play" />
              </span>
            </button>
          ) : (
            <ExerciseThumb exerciseId={exercise.id} muscle={exercise.muscle} size="lg" />
          )}
          <div className="row-main row-stack">
            <h2 className="exercise-title">{exercise.name}</h2>
            <span className="muted small">
              {exercise.muscle}
              {humanCoach && item.basis === 'trainer' && ' · carga de tu coach'}
              {exercise.maxWeightKg !== undefined && ` · tope ${formatWeight(exercise.maxWeightKg, unit)}`}
            </span>
          </div>
          <button type="button" className="icon-button menu-button" aria-label="Opciones del ejercicio" onClick={() => setMenuOpen(true)}>
            <Icon name="more" size="md" />
          </button>
        </div>
        {session.lowEnergy && (
          <p className="pain-note">Energía baja: hoy hacemos una serie menos y bajamos un poco el peso.</p>
        )}
        {session.removedForPain?.map(({ name, zone }) => (
          <p key={name} className="pain-note">
            Quitamos {name} de hoy: no hay una alternativa con tu equipo que no exija {ZONE_LABELS[zone].toLowerCase()}.{coachSeesChange}
          </p>
        ))}
        {item.replacedForPain && (
          <p className="pain-note">
            Reemplaza hoy a {item.replacedForPain.name}: este ejercicio no exige {ZONE_LABELS[item.replacedForPain.zone].toLowerCase()}.
            {coachSeesChange}
          </p>
        )}
        {item.mildPain && (
          <p className="pain-note">
            Molestia leve en {ZONE_LABELS[item.mildPain].toLowerCase()}: {lightenedLabel(exercise)}. Usa un rango sin dolor y detente si
            aumenta.
          </p>
        )}
        {item.basis !== 'trainer' && previous && <ProgressionNote previous={previous} unit={unit} />}

        <div className="session-stats">
          <div>
            <span className="muted small">Duración</span>
            <strong className={paused ? 'accent' : undefined}>{formatClock(activeDuration(session, now))}</strong>
          </div>
          <div>
            <span className="muted small">Series</span>
            <strong>
              {sets.done}/{sets.total}
            </strong>
          </div>
          <div>
            <span className="muted small">Volumen</span>
            <strong>
              {formatVolume(sessionVolumeKg(session), unit)} {unit}
            </strong>
          </div>
        </div>
      </section>

      <SetTable
        item={item}
        previous={previous}
        unit={unit}
        locked={timer?.exerciseIndex === exerciseIndex}
        runningMs={setRunning ? startedSetElapsed(session, now) : undefined}
        onUpdate={(setIndex, change) => dispatch({ type: 'update-set', exerciseIndex, setIndex, ...change })}
        onUndo={(setIndex) => dispatch({ type: 'toggle-set', exerciseIndex, setIndex, now: Date.now() })}
        onCompleteAll={paused ? undefined : () => dispatch({ type: 'complete-all', exerciseIndex, now: Date.now() })}
      />

      <div className="workout-footer">
        {paused && (
          <div className="paused-bar" role="status">
            <span className="row-main row-stack">
              <strong className="item-text">Sesión en pausa</strong>
              <span className="muted small">El tiempo y el descanso están detenidos.</span>
            </span>
            <ActionButton width="auto" icon="play" label="Reanudar" onClick={() => dispatch({ type: 'resume', now: Date.now() })} />
          </div>
        )}
        {!paused && pendingIndex !== -1 && !timer && !session.rest && !exerciseDone && (
          <SetActionButton
            setIndex={pendingIndex}
            started={setRunning}
            onStart={() =>
              dispatch({ type: exercise.measurement === 'time' ? 'start-set-timer' : 'start-set', exerciseIndex, setIndex: pendingIndex, now: Date.now() })
            }
            onFinish={() => dispatch({ type: 'toggle-set', exerciseIndex, setIndex: pendingIndex, now: Date.now() })}
          />
        )}
        {!paused && exerciseDone && (
          <ExerciseDoneCard
            item={item}
            upcoming={upcomingExercise(session)}
            remainingSeconds={session.ratingEndsAt && Math.max(0, Math.ceil((session.ratingEndsAt - now) / 1000))}
            unit={unit}
            onRate={(feedback) => dispatch({ type: 'rate-exercise', exerciseIndex, feedback })}
            onCorrect={(setIndex, value) => dispatch({ type: 'correct-set', exerciseIndex, setIndex, value })}
            onAdvance={() => dispatch({ type: 'advance' })}
          />
        )}
        {!paused && sets.done === sets.total && (
          <ActionButton icon="check" label="Terminar sesión" onClick={() => dispatch({ type: 'finish', now: Date.now() })} />
        )}
        {!paused && timer && (
          <SetTimerBar
            timer={timer}
            exerciseName={session.exercises[timer.exerciseIndex].exercise.name}
            now={now}
            onStartNow={() => dispatch({ type: 'start-set-timer', ...timerTarget(timer), now: Date.now() })}
            onFinishNow={() => dispatch({ type: 'toggle-set', ...timerTarget(timer), now: Date.now() })}
          />
        )}
        {!paused && session.rest && (
          <RestBar
            rest={session.rest}
            nextSet={pendingIndex + 1}
            now={now}
            onAdjust={(seconds) => dispatch({ type: 'adjust-rest', seconds, now: Date.now() })}
            onSkip={() => dispatch({ type: 'end-rest', now: Date.now() })}
          />
        )}
      </div>

      {demoOpen && mediaUrl && <ExerciseDemoSheet exercise={exercise} mediaUrl={mediaUrl} onClose={() => setDemoOpen(false)} />}

      {menuOpen && (
        <ExerciseMenu
          exercise={exercise}
          started={item.sets.some((set) => set.done)}
          sessionDoneSets={sets.done}
          onClose={() => setMenuOpen(false)}
          onPain={(reports) => close(() => onPain(exerciseIndex, reports))}
          onSkip={() => close(() => onSkip(exerciseIndex))}
          onRestartExercise={() => close(() => dispatch({ type: 'restart-exercise', exerciseIndex }))}
          onRestartSession={() => close(() => dispatch({ type: 'restart-session', now: Date.now() }))}
        />
      )}
    </div>
  );
}

function timerTarget({ exerciseIndex, setIndex }: SetTimer) {
  return { exerciseIndex, setIndex };
}

interface SetActionButtonProps {
  setIndex: number;
  /** La serie de repeticiones ya se empezó con ▶: el botón la termina (lo que lleva se ve en la tarjeta). */
  started: boolean;
  onStart: () => void;
  onFinish: () => void;
}

/**
 * Acción principal fija abajo: ▶ comenzar el ejercicio y ✓ terminar la serie. Las siguientes series
 * parten solas al terminar el descanso, así que «Comenzar» solo aparece en la primera.
 */
function SetActionButton({ setIndex, started, onStart, onFinish }: SetActionButtonProps) {
  return (
    <ActionButton
      icon={started ? 'check' : 'play'}
      label={started ? `Terminar serie ${setIndex + 1}` : 'Comenzar'}
      onClick={started ? onFinish : onStart}
    />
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
