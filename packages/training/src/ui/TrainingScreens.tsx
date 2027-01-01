import { constraintsFor, findAlternatives } from '../domain/adaptation';
import { applyPains, skipExercise } from '../domain/pain';
import { buildReplacement, strongPainZones } from '../domain/routine';
import { dayStatus } from '../domain/schedule';
import type { ReactNode } from 'react';
import type { PainReport, Session, SessionExercise, TrainingSetup } from '../domain/types';
import { DayCheckSheet } from './DayCheckSheet';
import { HomeScreen } from './HomeScreen';
import { SummaryScreen } from './SummaryScreen';
import { createId, type Training } from './useTraining';
import { WorkoutScreen } from './WorkoutScreen';

/** Si toca mostrar el resumen de la sesión recién terminada o la sesión en curso en vez del inicio. */
export function sessionOnScreen({ session, inWorkout }: Training, setup: TrainingSetup | undefined): boolean {
  return session?.finishedAt !== undefined || (session !== undefined && inWorkout && setup !== undefined);
}

/** Resumen de la sesión recién terminada o la sesión en curso; `null` si no hay ninguna de las dos a la vista. */
interface SessionScreensProps {
  training: Training;
  setup: TrainingSetup | undefined;
  /** Botón extra en la cabecera de la sesión en curso, junto a la pausa. */
  headerAction?: ReactNode;
}

export function SessionScreens({ training, setup, headerAction }: SessionScreensProps) {
  const { session, history, trainingPlan, weeklyTarget, unit } = training;
  if (session?.finishedAt !== undefined) {
    return (
      <SummaryScreen
        session={session}
        finishedAt={session.finishedAt}
        history={history}
        weeklyTarget={weeklyTarget ?? null}
        after={trainingPlan && dayStatus(trainingPlan, [...history, session], session.finishedAt, training.chosenRoutine, training.movedDays)}
        unit={unit}
        onDone={() => training.closeSummary(session)}
        onReopen={() => training.dispatch({ type: 'reopen', now: Date.now() })}
      />
    );
  }
  if (session && training.inWorkout && setup) return <Workout training={training} session={session} setup={setup} headerAction={headerAction} />;
  return null;
}

/** Conecta la pantalla de entrenamiento con los ajustes por molestia, que dependen del plan y el historial. */
function Workout({ training, session, setup, headerAction }: { training: Training; session: Session; setup: TrainingSetup; headerAction?: ReactNode }) {
  const { history, setSession } = training;
  const update = (change: (current: Session) => Session) => setSession((current) => current && change(current));

  /** Primera alternativa permitida en el lugar de la sesión, sin repetir ejercicios. */
  const replacementFor = (current: Session, used: Set<string>) => (item: SessionExercise, pains: PainReport[]) => {
    const [alternative] = findAlternatives(item.exercise, constraintsFor(current.placeId, setup, strongPainZones(pains)), used);
    if (!alternative) return undefined;
    used.add(alternative.id);
    return buildReplacement(item.slotId, alternative, item.sets.length, history, pains, createId);
  };

  return (
    <WorkoutScreen
      session={session}
      history={history}
      unit={training.unit}
      now={training.now}
      dispatch={training.dispatch}
      headerAction={headerAction}
      onBack={() => training.setInWorkout(false)}
      onPain={(index, reports) =>
        update((current) => applyPains(current, index, reports, replacementFor(current, new Set(current.exercises.map(({ exercise }) => exercise.id)))))
      }
      onSkip={(index) => update((current) => skipExercise(current, index))}
    />
  );
}

interface TrainingHomeProps {
  training: Training;
  setup: TrainingSetup;
  /** El plan se cargó desde la copia guardada (sin conexión). */
  offline?: boolean;
  /** Racha, días y volumen de la semana bajo lo de hoy. */
  showWeekStats?: boolean;
  /** El nombre de la rutina de hoy es un selector para hacer otra del plan. */
  canChooseRoutine?: boolean;
  /** La semana marca los días con rutina y cada día abre lo que se hizo o toca ese día. */
  showWeekDetail?: boolean;
  /** Nombre para el saludo del inicio. */
  userName?: string;
  /** Retoma la última sesión de hoy terminada antes de tiempo (la app que lo ofrece se encarga de su respaldo). */
  onResumeFinished?: (session: Session) => void;
  /** Botón extra junto al saludo del inicio. */
  headerAction?: ReactNode;
}

/** Inicio con lo que toca hoy y la consulta del día antes de empezar; `null` mientras no se sepa qué toca. */
export function TrainingHome(props: TrainingHomeProps) {
  const { training, setup, offline = false, showWeekStats, canChooseRoutine = false, showWeekDetail, userName, onResumeFinished, headerAction } = props;
  const { day, preferences, session, changePreferences, startSession } = training;
  if (!day) return null;
  return (
    <>
      <HomeScreen
        plan={training.plan}
        day={day}
        weeklyTarget={training.weeklyTarget ?? null}
        setup={setup}
        offline={offline}
        preferences={preferences}
        history={training.history}
        activeSession={session}
        unit={training.unit}
        now={training.now}
        onStart={() => (preferences.askDayCheck ? training.setCheckingDay(true) : startSession(undefined))}
        onContinue={() => training.setInWorkout(true)}
        onContinueAt={(exerciseIndex) => {
          training.dispatch({ type: 'select-exercise', exerciseIndex });
          training.setInWorkout(true);
        }}
        onFinish={training.finishSession}
        onSelectPlace={(place) => changePreferences({ ...preferences, place })}
        onPain={training.addTodayPains}
        onDismissPain={(zone) => changePreferences({ ...preferences, dismissedPainAlerts: [...preferences.dismissedPainAlerts, zone] })}
        showWeekStats={showWeekStats}
        onSelectRoutine={canChooseRoutine ? training.chooseRoutine : undefined}
        onMoveDay={canChooseRoutine ? training.changeDay : undefined}
        freeDays={training.freeDays}
        showWeekDetail={showWeekDetail}
        userName={userName}
        onResumeFinished={onResumeFinished}
        headerAction={headerAction}
      />
      {training.checkingDay && (
        <DayCheckSheet
          onCancel={() => training.setCheckingDay(false)}
          onStart={(dayCheck, stopAsking) => {
            if (stopAsking) changePreferences({ ...preferences, askDayCheck: false });
            startSession(dayCheck);
          }}
        />
      )}
    </>
  );
}
