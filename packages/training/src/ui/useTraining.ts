import { useCallback, useEffect, useState } from 'react';
import { mergePain } from '../domain/pain';
import { createSession, findRoutine, planFor, planRoutine, refreshSession } from '../domain/routine';
import { dayStatus, freeDaysToMove, isScheduled, moveDay, scheduledDaysPerWeek } from '../domain/schedule';
import { countSets, isStaleUnstarted, sessionReducer, type SessionAction } from '../domain/session';
import { isSameDay } from '../domain/history';
import type { DayCheck, PainReport, PlanRoutine, Preferences, Session, TrainingSetup, WeightUnit } from '../domain/types';
import {
  archiveSession,
  clearActiveSession,
  clearLocalData,
  loadActiveSession,
  loadHistory,
  loadPreferences,
  loadWeightUnit,
  saveActiveSession,
  saveHistory,
  savePreferences,
  saveWeightUnit,
  unarchiveSession,
} from '../storage/db';
import { useNow } from './useNow';

const STORAGE_ERROR = 'No se pudo guardar en el dispositivo. Los cambios recientes podrían perderse.';
/** Durante el entrenamiento el reloj mueve cronómetros; en las demás pantallas solo fecha y saludo. */
const WORKOUT_TICK_MS = 250;
const IDLE_TICK_MS = 30_000;

const DEFAULT_PREFERENCES: Preferences = { version: 3, place: 'gimnasio', dismissedPainAlerts: [], askDayCheck: true };

export const createId = () => crypto.randomUUID();

/**
 * Entrenamiento guardado en el teléfono: sesión en curso, historial, unidad y preferencias, con los
 * cronómetros y lo que toca hoy según `setup` (el plan que armó el coach en FitCore o la app en FitCoach).
 */
export function useTraining(setup: TrainingSetup | undefined, onFinished?: (session: Session) => void) {
  const [loaded, setLoaded] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [session, setSession] = useState<Session>();
  const [history, setHistory] = useState<Session[]>([]);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [inWorkout, setInWorkout] = useState(false);
  const [checkingDay, setCheckingDay] = useState(false);
  /** Molestias indicadas desde el inicio antes de empezar; ajustan la rutina mostrada y la sesión. */
  const [todayPains, setTodayPains] = useState<PainReport[]>([]);
  const [storageError, setStorageError] = useState<string>();

  const reportStorageError = useCallback(() => setStorageError(STORAGE_ERROR), []);

  useEffect(() => {
    Promise.all([loadActiveSession(), loadHistory(), loadWeightUnit(), loadPreferences()])
      .then(([storedSession, storedHistory, storedUnit, storedPreferences]) => {
        setSession(storedSession);
        setHistory(storedHistory);
        if (storedUnit) setUnit(storedUnit);
        if (storedPreferences) setPreferences(storedPreferences);
      })
      .catch(() => setStorageError('No se pudieron leer los datos guardados en el dispositivo.'))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    // Una sesión vieja sin series se descarta (más abajo): guardarla la dejaría volver en el próximo arranque.
    if (session && !isStaleUnstarted(session, Date.now())) saveActiveSession(session).catch(reportStorageError);
  }, [session, reportStorageError]);

  const dispatch = useCallback((action: SessionAction) => {
    setSession((current) => current && sessionReducer(current, action));
  }, []);

  /**
   * Al salir de la app (o cerrarla) la sesión en curso se pausa: el tiempo, el descanso y las series por tiempo quedan
   * donde estaban, y al volver se ve «Sesión en pausa» con «Reanudar».
   */
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') dispatch({ type: 'pause', now: Date.now() });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [dispatch]);

  /** Lo mismo al dejar la pantalla del entrenamiento (atrás o a otra pantalla): nada corre mientras no se ve. */
  useEffect(() => {
    if (!inWorkout) dispatch({ type: 'pause', now: Date.now() });
  }, [inWorkout, dispatch]);

  const timing = inWorkout && session !== undefined && session.finishedAt === undefined;
  const now = useNow(timing ? WORKOUT_TICK_MS : IDLE_TICK_MS);

  /**
   * Una sesión de un día anterior en la que no se hizo ninguna serie no tiene nada que conservar: se descarta. Si no, el
   * inicio la seguiría mostrando «en curso» aunque hoy sea de descanso. Una con series hechas se conserva.
   */
  const staleUnstarted = loaded && session !== undefined && isStaleUnstarted(session, now);
  useEffect(() => {
    if (!staleUnstarted) return;
    setSession(undefined);
    clearActiveSession().catch(reportStorageError);
  }, [staleUnstarted, reportStorageError]);

  useEffect(() => {
    if (session?.rest && now >= session.rest.endsAt) dispatch({ type: 'end-rest', now: session.rest.endsAt });
  }, [now, session?.rest, dispatch]);

  useEffect(() => {
    if (session?.ratingEndsAt && now >= session.ratingEndsAt) dispatch({ type: 'advance' });
  }, [now, session?.ratingEndsAt, dispatch]);

  useEffect(() => {
    const timer = session?.setTimer;
    if (timer && now >= timer.endsAt) {
      dispatch({ type: 'toggle-set', exerciseIndex: timer.exerciseIndex, setIndex: timer.setIndex, now: timer.endsAt });
    }
  }, [now, session?.setTimer, dispatch]);

  useEffect(() => {
    if (setup) setSession((current) => current && refreshSession(current, setup, history, createId));
  }, [setup, history]);

  /** Lugar de hoy: el de la sesión en curso o el elegido, si hay plan para ese lugar. */
  const trainingPlan = setup && (planFor(setup, session?.placeId ?? preferences.place) ?? setup.plans[0]);

  /** Rutina elegida hoy para este lugar en lugar de la asignada; la elección de otro día ya no rige. */
  const choice = preferences.chosenRoutine;
  const chosenRoutine =
    setup && trainingPlan && choice && choice.place === trainingPlan.place && isSameDay(new Date(now), choice.chosenAt)
      ? findRoutine(setup, choice.place, choice.workoutId)
      : undefined;

  /** Qué toca hoy en el plan del lugar: rutina pendiente, día cumplido o descanso. */
  const movedDays = preferences.movedDays ?? [];
  const day = trainingPlan && dayStatus(trainingPlan, history, now, chosenRoutine, movedDays);
  /** Días libres a los que se puede pasar lo de otro día. */
  const freeDays = setup ? freeDaysToMove(setup, now, movedDays) : [];
  const weeklyTarget = trainingPlan && isScheduled(trainingPlan) ? scheduledDaysPerWeek(trainingPlan) : (setup?.daysPerWeek ?? null);

  /** La rutina de la sesión en curso o la pendiente de hoy; no hay en un día cumplido o de descanso. */
  const todayPlan = (dayCheck?: DayCheck) => {
    if (!setup || !trainingPlan) return undefined;
    const routine = (session && findRoutine(setup, trainingPlan.place, session.workoutId)) ?? (day?.kind === 'routine' ? day.routine : undefined);
    return routine && planRoutine(routine, trainingPlan.place, setup, history, dayCheck);
  };

  const changeUnit = (next: WeightUnit) => {
    setUnit(next);
    saveWeightUnit(next).catch(reportStorageError);
  };

  const changePreferences = (next: Preferences) => {
    setPreferences(next);
    savePreferences(next).catch(reportStorageError);
  };

  /** Pasa las rutinas de un día a otro; si es el de hoy, la rutina elegida para hoy, si había, queda sin efecto. */
  const changeDay = (from: Date, target: Date) => {
    const chosen = isSameDay(from, now) ? undefined : preferences.chosenRoutine;
    changePreferences({ ...preferences, chosenRoutine: chosen, movedDays: moveDay(movedDays, now, from, target) });
  };

  const chooseRoutine = (routine: PlanRoutine) => {
    if (!trainingPlan) return;
    changePreferences({ ...preferences, chosenRoutine: { place: trainingPlan.place, workoutId: String(routine.id), chosenAt: Date.now() } });
  };

  const startSession = (dayCheck: DayCheck | undefined) => {
    const check: DayCheck = { energy: dayCheck?.energy ?? 'normal', pains: (dayCheck?.pains ?? []).reduce(mergePain, todayPains) };
    const startPlan = todayPlan(check);
    if (!startPlan) return;
    setSession(createSession(startPlan, check, Date.now(), createId));
    setTodayPains([]);
    setCheckingDay(false);
    setInWorkout(true);
  };

  /** Una sesión sin series completadas se descarta para no contar en el historial ni en la racha. */
  const finishSession = () => {
    if (!session) return;
    if (countSets(session).done > 0) {
      dispatch({ type: 'finish', now: Date.now() });
      return;
    }
    clearActiveSession()
      .then(() => setSession(undefined))
      .catch(reportStorageError);
  };

  /**
   * Trae al teléfono datos guardados en otro lado (un respaldo): suma al historial las sesiones terminadas que faltan,
   * retoma la sesión en curso respaldada si en el teléfono no hay otra y, si vienen, reemplaza preferencias y unidad.
   */
  const restoreData = async (restored: { sessions: Session[]; active?: Session; preferences?: Preferences; unit?: WeightUnit }) => {
    if (restored.active && !session && !isStaleUnstarted(restored.active, Date.now())) setSession(restored.active);
    const known = new Set(history.map((session) => session.id));
    const missing = restored.sessions.filter((session) => !known.has(session.id));
    await saveHistory(missing);
    if (restored.preferences) await savePreferences(restored.preferences);
    if (restored.unit) await saveWeightUnit(restored.unit);
    setHistory((current) => [...current, ...missing].sort((a, b) => a.startedAt - b.startedAt));
    if (restored.preferences) setPreferences(restored.preferences);
    if (restored.unit) setUnit(restored.unit);
  };

  /** Borra del teléfono todo lo entrenado y las preferencias, y vuelve al estado inicial. */
  const clearData = () =>
    clearLocalData().then(() => {
      setSession(undefined);
      setHistory([]);
      setUnit('kg');
      setPreferences(DEFAULT_PREFERENCES);
      setInWorkout(false);
      setCheckingDay(false);
      setTodayPains([]);
    });

  const closeSummary = (finished: Session) => {
    archiveSession(finished)
      .then(() => {
        setHistory((current) => [...current, finished]);
        setSession(undefined);
        setInWorkout(false);
        onFinished?.(finished);
      })
      .catch(reportStorageError);
  };

  /** Vuelve a una sesión ya guardada en el historial, como si se hubiera reabierto desde su resumen. */
  const reopenFinished = async (finished: Session) => {
    const reopened = sessionReducer(finished, { type: 'reopen', now: Date.now() });
    await unarchiveSession(reopened);
    setHistory((current) => current.filter((session) => session.id !== finished.id));
    setSession(reopened);
    setInWorkout(true);
  };

  return {
    loaded,
    preferences,
    session,
    setSession,
    history,
    unit,
    now,
    dispatch,
    inWorkout,
    setInWorkout,
    checkingDay,
    setCheckingDay,
    todayPains,
    addTodayPains: (reports: PainReport[]) => setTodayPains((current) => reports.reduce(mergePain, current)),
    storageError,
    reportStorageError,
    trainingPlan,
    chosenRoutine,
    chooseRoutine,
    movedDays,
    freeDays,
    changeDay,
    day,
    weeklyTarget,
    plan: todayPlan({ energy: 'normal', pains: todayPains }),
    changeUnit,
    changePreferences,
    startSession,
    finishSession,
    closeSummary,
    reopenFinished,
    clearData,
    restoreData,
  };
}

export type Training = ReturnType<typeof useTraining>;
