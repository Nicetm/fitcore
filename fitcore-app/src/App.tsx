import { App as NativeApp } from '@capacitor/app';
import { useCallback, useEffect, useState } from 'react';
import { useAccount } from './account/AccountGate';
import { enablePush } from './account/notifications';
import { syncSessions } from './account/sessionSync';
import { loadSetup, type LoadedSetup, type PlanNews } from './account/setup';
import { constraintsFor, findAlternatives } from './domain/adaptation';
import { applyPains, mergePain, skipExercise } from './domain/pain';
import { buildReplacement, createSession, findRoutine, planFor, planRoutine, refreshSession, strongPainZones } from './domain/routine';
import { dayStatus, isScheduled, scheduledDaysPerWeek } from './domain/schedule';
import { countSets, sessionReducer, type SessionAction } from './domain/session';
import type { DayCheck, PainReport, Preferences, Session, SessionExercise, TrainingSetup, WeightUnit } from './domain/types';
import {
  archiveSession,
  clearActiveSession,
  loadActiveSession,
  loadHistory,
  loadPreferences,
  loadWeightUnit,
  saveActiveSession,
  savePreferences,
  saveWeightUnit,
} from './storage/db';
import { BottomNav, type Tab } from './ui/BottomNav';
import { DayCheckSheet } from './ui/DayCheckSheet';
import { HomeScreen, NoPlanScreen } from './ui/HomeScreen';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { PlanNewsSheet } from './ui/PlanNewsSheet';
import { ProfileScreen } from './ui/ProfileScreen';
import { SummaryScreen } from './ui/SummaryScreen';
import { installBackButton, useBack } from './ui/useBack';
import { useNow } from './ui/useNow';
import { WorkoutScreen } from './ui/WorkoutScreen';

const STORAGE_ERROR = 'No se pudo guardar en el dispositivo. Los cambios recientes podrían perderse.';
/** Durante el entrenamiento el reloj mueve cronómetros; en las demás pantallas solo fecha y saludo. */
const WORKOUT_TICK_MS = 250;
const IDLE_TICK_MS = 30_000;
/** La pantalla de carga (logo + FITCORE) se ve al menos este tiempo para que no aparezca como un destello. */
const MIN_LOADING_MS = 900;

const DEFAULT_PREFERENCES: Preferences = { version: 3, place: 'gimnasio', dismissedPainAlerts: [], askDayCheck: true };

const createId = () => crypto.randomUUID();

/** Suma novedades que llegan antes de que el cliente cierre la hoja, sin repetir líneas. */
function mergeNews(current: PlanNews[], incoming: PlanNews[]): PlanNews[] {
  const merged = new Map(current.map((news) => [news.place, news.changes]));
  for (const { place, changes } of incoming) merged.set(place, [...new Set([...(merged.get(place) ?? []), ...changes])]);
  return [...merged].map(([place, changes]) => ({ place, changes }));
}

export function App() {
  const { account } = useAccount();
  const [loaded, setLoaded] = useState(false);
  const [loadedSetup, setLoadedSetup] = useState<LoadedSetup>();
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [session, setSession] = useState<Session>();
  const [history, setHistory] = useState<Session[]>([]);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [inWorkout, setInWorkout] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [checkingDay, setCheckingDay] = useState(false);
  /** Molestias indicadas desde el inicio antes de empezar; ajustan la rutina mostrada y la sesión. */
  const [todayPains, setTodayPains] = useState<PainReport[]>([]);
  const [storageError, setStorageError] = useState<string>();
  const [planNews, setPlanNews] = useState<PlanNews[]>([]);

  const reportStorageError = useCallback(() => setStorageError(STORAGE_ERROR), []);

  /** Sin plan descargado ni copia guardada se mantiene lo que ya se mostraba. */
  const applySetup = useCallback((result: LoadedSetup | undefined) => {
    if (!result) return;
    setLoadedSetup(result);
    if (result.news.length > 0) setPlanNews((current) => mergeNews(current, result.news));
  }, []);

  useEffect(installBackButton, []);
  useBack(() => setTab('home'), tab === 'profile' && !inWorkout);

  useEffect(() => {
    const minimumLoading = new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS));
    Promise.all([loadActiveSession(), loadHistory(), loadWeightUnit(), loadPreferences(), loadSetup(account.id), minimumLoading])
      .then(([storedSession, storedHistory, storedUnit, storedPreferences, setup]) => {
        setSession(storedSession);
        setHistory(storedHistory);
        if (storedUnit) setUnit(storedUnit);
        if (storedPreferences) setPreferences(storedPreferences);
        applySetup(setup);
      })
      .catch(() => setStorageError('No se pudieron leer los datos guardados en el dispositivo.'))
      .finally(() => setLoaded(true));
  }, [account.id, applySetup]);

  /** El plan se vuelve a descargar al volver a la app (por ejemplo, al tocar un aviso) y al llegar un aviso con la app abierta. */
  useEffect(() => {
    if (!loaded) return;
    const reload = () => void loadSetup(account.id).then(applySetup).catch(reportStorageError);
    const resume = NativeApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) reload();
    });
    const stopPush = enablePush(reload);
    return () => {
      void resume.then((handle) => handle.remove());
      stopPush();
    };
  }, [loaded, account.id, applySetup, reportStorageError]);

  useEffect(() => {
    if (session) saveActiveSession(session).catch(reportStorageError);
  }, [session, reportStorageError]);

  /** El trainer ve en la web lo entrenado: cada sesión archivada se envía (y las pendientes, al abrir la app). */
  useEffect(() => {
    if (loaded) void syncSessions(history);
  }, [loaded, history]);

  const dispatch = useCallback((action: SessionAction) => {
    setSession((current) => current && sessionReducer(current, action));
  }, []);

  const timing = inWorkout && session !== undefined && session.finishedAt === undefined;
  const now = useNow(timing ? WORKOUT_TICK_MS : IDLE_TICK_MS);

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

  const setup = loadedSetup?.setup;

  useEffect(() => {
    if (setup) setSession((current) => current && refreshSession(current, setup, history, createId));
  }, [setup, history]);
  /** Lugar de hoy: el de la sesión en curso o el elegido, si el trainer armó plan para ese lugar. */
  const trainingPlan = setup && (planFor(setup, session?.placeId ?? preferences.place) ?? setup.plans[0]);

  /** Qué toca hoy en el plan del lugar: rutina pendiente, día cumplido o descanso. */
  const day = trainingPlan && dayStatus(trainingPlan, history, now);
  const weeklyTarget = trainingPlan && isScheduled(trainingPlan) ? scheduledDaysPerWeek(trainingPlan) : (setup?.daysPerWeek ?? null);

  /** La rutina de la sesión en curso o la pendiente de hoy; no hay en un día cumplido o de descanso. */
  const todayPlan = (dayCheck?: DayCheck) => {
    if (!setup || !trainingPlan) return undefined;
    const routine = (session && findRoutine(setup, trainingPlan.place, session.workoutId)) ?? (day?.kind === 'routine' ? day.routine : undefined);
    return routine && planRoutine(routine, trainingPlan.place, setup, history, dayCheck);
  };

  const plan = todayPlan({ energy: 'normal', pains: todayPains });

  const changeUnit = (next: WeightUnit) => {
    setUnit(next);
    saveWeightUnit(next).catch(reportStorageError);
  };

  const changePreferences = (next: Preferences) => {
    setPreferences(next);
    savePreferences(next).catch(reportStorageError);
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

  const closeSummary = (finished: Session) => {
    archiveSession(finished)
      .then(() => {
        setHistory((current) => [...current, finished]);
        setSession(undefined);
        setInWorkout(false);
      })
      .catch(reportStorageError);
  };

  const renderScreen = () => {
    if (!loaded) return <LoadingScreen name="FitCore" />;

    if (session?.finishedAt !== undefined) {
      return (
        <SummaryScreen
          session={session}
          finishedAt={session.finishedAt}
          history={history}
          weeklyTarget={weeklyTarget ?? null}
          after={trainingPlan && dayStatus(trainingPlan, [...history, session], session.finishedAt)}
          unit={unit}
          onDone={() => closeSummary(session)}
        />
      );
    }

    if (session && inWorkout && setup) {
      return <Workout session={session} history={history} setup={setup} unit={unit} now={now} dispatch={dispatch} setSession={setSession} onBack={() => setInWorkout(false)} />;
    }

    return (
      <>
        {tab === 'profile' ? (
          <ProfileScreen
            careZones={setup?.careZones ?? []}
            homeEquipment={setup?.homeEquipment ?? []}
            onHomeEquipmentSaved={() => void loadSetup(account.id).then(applySetup).catch(reportStorageError)}
            preferences={preferences}
            unit={unit}
            onChange={changePreferences}
            onUnitChange={changeUnit}
          />
        ) : setup && day ? (
          <HomeScreen
            plan={plan}
            day={day}
            weeklyTarget={weeklyTarget ?? null}
            setup={setup}
            offline={loadedSetup?.offline ?? false}
            preferences={preferences}
            history={history}
            activeSession={session}
            unit={unit}
            now={now}
            onStart={() => (preferences.askDayCheck ? setCheckingDay(true) : startSession(undefined))}
            onContinue={() => setInWorkout(true)}
            onContinueAt={(exerciseIndex) => {
              dispatch({ type: 'select-exercise', exerciseIndex });
              setInWorkout(true);
            }}
            onFinish={finishSession}
            onSelectPlace={(place) => changePreferences({ ...preferences, place })}
            onPain={(reports) => setTodayPains((current) => reports.reduce(mergePain, current))}
            onDismissPain={(zone) => changePreferences({ ...preferences, dismissedPainAlerts: [...preferences.dismissedPainAlerts, zone] })}
          />
        ) : (
          <NoPlanScreen offline={loadedSetup === undefined} />
        )}
        <BottomNav tab={tab} onChange={setTab} />
        {checkingDay && (
          <DayCheckSheet
            onCancel={() => setCheckingDay(false)}
            onStart={(dayCheck, stopAsking) => {
              if (stopAsking) changePreferences({ ...preferences, askDayCheck: false });
              startSession(dayCheck);
            }}
          />
        )}
        {planNews.length > 0 && <PlanNewsSheet news={planNews} sessionKept={session !== undefined && countSets(session).done > 0} onClose={() => setPlanNews([])} />}
      </>
    );
  };

  return (
    <>
      {storageError && (
        <p className="alert" role="alert">
          {storageError}
        </p>
      )}
      {renderScreen()}
    </>
  );
}

interface WorkoutProps {
  session: Session;
  history: Session[];
  setup: TrainingSetup;
  unit: WeightUnit;
  now: number;
  dispatch: (action: SessionAction) => void;
  setSession: (update: (current: Session | undefined) => Session | undefined) => void;
  onBack: () => void;
}

/** Conecta la pantalla de entrenamiento con los ajustes por molestia, que dependen del plan y el historial. */
function Workout({ session, history, setup, unit, now, dispatch, setSession, onBack }: WorkoutProps) {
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
      unit={unit}
      now={now}
      dispatch={dispatch}
      onBack={onBack}
      onPain={(index, reports) =>
        update((current) => applyPains(current, index, reports, replacementFor(current, new Set(current.exercises.map(({ exercise }) => exercise.id)))))
      }
      onSkip={(index) => update((current) => skipExercise(current, index))}
    />
  );
}
