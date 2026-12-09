import { useCallback, useEffect, useMemo, useState } from 'react';
import { constraintsFor, findAlternatives } from './domain/adaptation';
import { applyPain, mergePain, replaceExercise, skipExercise } from './domain/pain';
import { buildSessionExercise, createSession, findWorkout, nextWorkout, planWorkout, strongPainZones } from './domain/routine';
import { canSwapExercise, countSets, sessionReducer, type SessionAction } from './domain/session';
import type { DayCheck, Exercise, PainReport, Profile, Session, SessionExercise, WeightUnit } from './domain/types';
import {
  archiveSession,
  clearActiveSession,
  loadActiveSession,
  loadHistory,
  loadProfile,
  loadWeightUnit,
  saveActiveSession,
  saveProfile,
  saveWeightUnit,
} from './storage/db';
import { BottomNav, type Tab } from './ui/BottomNav';
import { DayCheckSheet } from './ui/DayCheckSheet';
import { HomeScreen } from './ui/HomeScreen';
import { LoadingScreen } from './ui/Logo';
import { Onboarding } from './ui/Onboarding';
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

const createId = () => crypto.randomUUID();

export function App() {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile>();
  const [session, setSession] = useState<Session>();
  const [history, setHistory] = useState<Session[]>([]);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [inWorkout, setInWorkout] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [checkingDay, setCheckingDay] = useState(false);
  /** Molestias indicadas desde el inicio antes de empezar; ajustan la rutina mostrada y la sesión. */
  const [todayPains, setTodayPains] = useState<PainReport[]>([]);
  const [storageError, setStorageError] = useState<string>();

  const reportStorageError = useCallback(() => setStorageError(STORAGE_ERROR), []);

  useEffect(installBackButton, []);
  useBack(() => setTab('home'), tab === 'profile' && !inWorkout);

  useEffect(() => {
    const minimumLoading = new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS));
    Promise.all([loadActiveSession(), loadHistory(), loadWeightUnit(), loadProfile(), minimumLoading])
      .then(([storedSession, storedHistory, storedUnit, storedProfile]) => {
        setSession(storedSession);
        setHistory(storedHistory);
        setInWorkout(storedSession !== undefined);
        if (storedUnit) setUnit(storedUnit);
        setProfile(storedProfile);
      })
      .catch(() => setStorageError('No se pudieron leer los datos guardados en el dispositivo.'))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (session) saveActiveSession(session).catch(reportStorageError);
  }, [session, reportStorageError]);

  const dispatch = useCallback((action: SessionAction) => {
    setSession((current) => current && sessionReducer(current, action));
  }, []);

  const timing = inWorkout && session !== undefined && session.finishedAt === undefined;
  const now = useNow(timing ? WORKOUT_TICK_MS : IDLE_TICK_MS);

  useEffect(() => {
    if (session?.rest && now >= session.rest.endsAt) dispatch({ type: 'end-rest' });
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

  const plan = useMemo(() => {
    if (!profile) return undefined;
    const workout = (session && findWorkout(session.workoutId)) ?? nextWorkout(profile, history);
    return planWorkout(workout, profile, history, { energy: 'normal', pains: todayPains });
  }, [profile, session, history, todayPains]);

  const changeUnit = (next: WeightUnit) => {
    setUnit(next);
    saveWeightUnit(next).catch(reportStorageError);
  };

  const changeProfile = (next: Profile) => {
    setProfile(next);
    saveProfile(next).catch(reportStorageError);
  };

  const startSession = (dayCheck: DayCheck | undefined, current: Profile) => {
    const day: DayCheck = { energy: dayCheck?.energy ?? 'normal', pains: (dayCheck?.pains ?? []).reduce(mergePain, todayPains) };
    const todayPlan = planWorkout(nextWorkout(current, history), current, history, day);
    setSession(createSession(todayPlan, day, Date.now(), createId));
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
    if (!loaded) return <LoadingScreen />;

    if (!profile) {
      return (
        <Onboarding
          planFor={(draft) => planWorkout(nextWorkout(draft, history), draft, history)}
          onFinish={(created, startNow) => {
            changeProfile(created);
            if (startNow) startSession(undefined, created);
          }}
        />
      );
    }

    if (session?.finishedAt !== undefined) {
      return (
        <SummaryScreen
          session={session}
          finishedAt={session.finishedAt}
          history={history}
          weeklyTarget={profile.daysPerWeek}
          unit={unit}
          onDone={() => closeSummary(session)}
        />
      );
    }

    if (session && inWorkout) {
      return <Workout session={session} history={history} profile={profile} unit={unit} now={now} dispatch={dispatch} setSession={setSession} onProfileChange={changeProfile} onBack={() => setInWorkout(false)} />;
    }

    return (
      <>
        {tab === 'profile' ? (
          <ProfileScreen profile={profile} unit={unit} onChange={changeProfile} onUnitChange={changeUnit} />
        ) : (
          plan && (
            <HomeScreen
              plan={plan}
              profile={profile}
              history={history}
              activeSession={session}
              unit={unit}
              now={now}
              onStart={() => (profile.askDayCheck ? setCheckingDay(true) : startSession(undefined, profile))}
              onContinue={() => setInWorkout(true)}
              onFinish={finishSession}
              onSelectPlace={(activePlaceId) => changeProfile({ ...profile, activePlaceId })}
              onPain={(report) => setTodayPains((current) => mergePain(current, report))}
              onCareZone={(zone) => changeProfile({ ...profile, careZones: [...profile.careZones, zone] })}
              onDismissPain={(zone) => changeProfile({ ...profile, dismissedPainAlerts: [...profile.dismissedPainAlerts, zone] })}
            />
          )
        )}
        <BottomNav tab={tab} onChange={setTab} />
        {checkingDay && (
          <DayCheckSheet
            onCancel={() => setCheckingDay(false)}
            onStart={(dayCheck, stopAsking) => {
              const current = stopAsking ? { ...profile, askDayCheck: false } : profile;
              if (stopAsking) changeProfile(current);
              startSession(dayCheck, current);
            }}
          />
        )}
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
  profile: Profile;
  unit: WeightUnit;
  now: number;
  dispatch: (action: SessionAction) => void;
  setSession: (update: (current: Session | undefined) => Session | undefined) => void;
  onProfileChange: (profile: Profile) => void;
  onBack: () => void;
}

/** Conecta la pantalla de entrenamiento con los cambios de ejercicio que dependen del perfil y el historial. */
function Workout({ session, history, profile, unit, now, dispatch, setSession, onProfileChange, onBack }: WorkoutProps) {
  const build = (item: SessionExercise, exercise: Exercise, pains: PainReport[]) =>
    buildSessionExercise(item.slotId, exercise, item.sets.length, history, profile, pains, createId);

  /** Primera alternativa permitida, sin repetir ejercicios de la sesión. */
  const firstAlternative = (current: Session, item: SessionExercise, pains: PainReport[], target: Profile, used: Set<string>) => {
    const [alternative] = findAlternatives(item.exercise, constraintsFor(target, strongPainZones(pains), current.placeId), used);
    if (!alternative) return undefined;
    used.add(alternative.id);
    return build(item, alternative, pains);
  };

  const usedIds = (current: Session) => new Set(current.exercises.map(({ exercise }) => exercise.id));

  const update = (change: (current: Session) => Session) => setSession((current) => current && change(current));

  return (
    <WorkoutScreen
      session={session}
      history={history}
      unit={unit}
      now={now}
      dispatch={dispatch}
      onBack={onBack}
      alternativesFor={(index) =>
        findAlternatives(session.exercises[index].exercise, constraintsFor(profile, strongPainZones(session.pains), session.placeId), usedIds(session))
      }
      onReplace={(index, exercise, permanent) => {
        const item = session.exercises[index];
        update((current) => replaceExercise(current, index, build(item, exercise, current.pains)));
        if (permanent) onProfileChange({ ...profile, swaps: { ...profile.swaps, [item.slotId]: exercise.id } });
      }}
      onPain={(index, report) =>
        update((current) => {
          const used = usedIds(current);
          return applyPain(current, index, report, (item, pains) => firstAlternative(current, item, pains, profile, used));
        })
      }
      onExclude={(index) => {
        const item = session.exercises[index];
        const next = { ...profile, excluded: [...profile.excluded, item.exercise.id] };
        onProfileChange(next);
        if (canSwapExercise(item)) {
          update((current) => replaceExercise(current, index, firstAlternative(current, item, current.pains, next, usedIds(current))));
        }
      }}
      onSkip={(index) => update((current) => skipExercise(current, index))}
    />
  );
}
