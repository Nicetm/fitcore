import { App as NativeApp } from '@capacitor/app';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { todayInChile } from '@fitcore/shared/membership';
import { BottomNav, type Tab } from '@fitcore/training/ui/BottomNav';
import { SessionKcalContext } from '@fitcore/training/ui/calories';
import { HumanCoachContext } from '@fitcore/training/ui/coach';
import { sessionOnScreen, SessionScreens, TrainingHome } from '@fitcore/training/ui/TrainingScreens';
import { installBackButton, useBack } from '@fitcore/training/ui/useBack';
import { useTraining } from '@fitcore/training/ui/useTraining';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sortChecks, weightOn, type BodyCheck } from './domain/bodyChecks';
import { GLASS_ML, waterGoalMl } from './domain/health';
import { callName } from './domain/profile';
import { sessionKcal } from './domain/calories';
import { buildDayInfo } from './domain/voiceDay';
import { exportData } from './dataExport';
import { useMeals } from './useMeals';
import { MealsScreen } from './ui/MealsScreen';
import { buildSetup } from './domain/plan';
import { DEFAULT_REMINDERS, plannedReminders, type ReminderSettings } from './domain/reminders';
import { sessionReducer } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import type { ActivityLevel, ActivityLog, Profile, WaterLog } from './domain/types';
import { SETUP_STEPS, TOUR_STEPS, type GuideStep, type SetupStep } from './domain/guide';
import { DEFAULT_VOICE_NAME, type VoiceName } from './domain/voice';
import { isCurrent, LEGAL_VERSION, type LegalAcceptance } from './domain/legal';
import { LegalScreen } from './ui/LegalScreen';
import {
  askNotificationsIfNeeded,
  onReminderOpened,
  onWaterAnswered,
  replaceReminders,
  requestNotifications,
  discardWaterAnswers,
  takeShownWaterReminders,
  takeWaterAnswers,
  type OpenedReminder,
} from './notifications';
import { storage } from './storage';
import { AuthScreen } from './ui/AuthScreen';
import { useCloudAccount } from './useCloudAccount';
import { OtherAccountError, UnsavedDataError } from './cloud';
import { BodyCheckSheet } from './ui/BodyCheckCard';
import { GuideTour } from './ui/GuideTour';
import { NoRoutinesScreen } from './ui/NoRoutinesScreen';
import { RestoreFailedScreen } from './ui/RestoreFailedScreen';
import { Onboarding, type ProfileSection } from './ui/Onboarding';
import { ProfileScreen } from './ui/ProfileScreen';
import { PullToRefresh } from './ui/PullToRefresh';
import { SetupGuide } from './ui/SetupGuide';
import { SettingsScreen } from './ui/SettingsScreen';
import { HealthScreen } from './ui/HealthScreen';
import { StatsScreen } from './ui/StatsScreen';
import { HOME_TOUR, workoutTour } from './ui/tours';
import { VoiceButton } from './ui/VoiceButton';
import { WelcomeScreen } from './ui/WelcomeScreen';
import { useVoiceControl } from './useVoiceControl';
import { WaterCheckSheet } from './ui/WaterCheckSheet';

const TABS: Tab[] = ['home', 'stats', 'meals', 'health', 'profile'];

/** La pantalla de carga (logo + FITCOACH) se ve al menos este tiempo para que no aparezca como un destello. */
const MIN_LOADING_MS = 900;

/** FitCoach: la app es el coach. Arma el plan con el perfil y guarda todo en el teléfono. */
export function App() {
  const [profile, setProfile] = useState<Profile | null>(storage.loadProfile);
  const [water, setWater] = useState<WaterLog>(storage.loadWater);
  /** Cómo fue cada día elegido en Salud; los demás días son el más común del perfil. */
  const [activity, setActivity] = useState<ActivityLog>(storage.loadActivity);
  const [minimumShown, setMinimumShown] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  /** Parte del perfil que se está editando desde Perfil, si hay. */
  const [editing, setEditing] = useState<ProfileSection>();
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(storage.loadReminders);
  const [reminderError, setReminderError] = useState<string>();
  const [openedReminder, setOpenedReminder] = useState<OpenedReminder>();
  /** Avisos de agua por responder en la app: uno por cada aviso tocado o que quedó sin responder en la barra. */
  const [waterQuestions, setWaterQuestions] = useState(0);
  /** Pasos de la guía de primer uso ya hechos. */
  const [guide, setGuide] = useState<GuideStep[]>(storage.loadGuide);
  /** La guía abrió el registro de medidas. */
  const [recordingCheck, setRecordingCheck] = useState(false);
  /** Encender el control por voz cada vez que se abre la app (Ajustes); si no, parte apagado. */
  const [voiceAutoStart, setVoiceAutoStart] = useState<boolean>(storage.loadVoiceAutoStart);
  /** Control por voz encendido; escucha solo durante la sesión. */
  const [voiceOn, setVoiceOn] = useState(voiceAutoStart);
  const [voiceError, setVoiceError] = useState<string>();
  /** El coach saluda al prender el micrófono, una vez; no al retomar la escucha. */
  const greetRef = useRef(voiceAutoStart);
  const [resumeError, setResumeError] = useState<string>();
  /** Foto de perfil elegida en la app; sin ella se usa la de la cuenta de Google, si hay. */
  const [avatar, setAvatar] = useState<string | null>(storage.loadAvatar);
  /** Términos y privacidad aceptados (versión y fecha). */
  const [legal, setLegal] = useState<LegalAcceptance | null>(storage.loadLegal);
  const [voiceName, setVoiceName] = useState<VoiceName>(storage.loadVoiceName);
  /** Voz con que habla el coach; sin elegir, la del teléfono. */
  const [coachVoice, setCoachVoice] = useState<string | null>(storage.loadCoachVoice);
  /** Ajustes abiertos desde Perfil. */
  const [inSettings, setInSettings] = useState(false);
  const [checks, setChecks] = useState<BodyCheck[]>(storage.loadChecks);
  /** Al cargar se descartó algún dato dañado del teléfono (después de leerlos todos, arriba). */
  const [discardedData, setDiscardedData] = useState(storage.hasDiscarded);
  /** Sube con cada recarga manual para volver a programar los avisos aunque no haya cambiado nada. */
  const [refreshCount, setRefreshCount] = useState(0);
  const setup = useMemo(() => (profile ? buildSetup(profile) : undefined), [profile]);
  const training = useTraining(setup);
  const meals = useMeals();
  const today = todayInChile(new Date(training.now));

  const workoutRunning = training.inWorkout && training.session !== undefined && training.session.finishedAt === undefined;
  const inSetup = !guide.includes('listo');
  /** Fuera de la sesión el coach también escucha, salvo en la guía, editando el perfil o en el resumen de la sesión. */
  const voiceAvailable = profile !== null && !inSetup && editing === undefined && training.session?.finishedAt === undefined;
  /** «Empezar entrenamiento» por voz: lo mismo que el botón del inicio. */
  const startWorkoutByVoice = () => {
    setInSettings(false);
    setTab('home');
    if (training.session) training.setInWorkout(true);
    else if (training.preferences.askDayCheck) training.setCheckingDay(true);
    else training.startSession(undefined);
  };
  useVoiceControl({
    enabled: voiceOn && voiceAvailable,
    name: voiceName,
    voice: coachVoice,
    userName: profile ? callName(profile) : '',
    greetRef,
    session: workoutRunning ? training.session : undefined,
    day: profile
      ? buildDayInfo({
          profile,
          today,
          now: training.now,
          day: training.day,
          plan: training.plan,
          session: training.session,
          history: training.history,
          weeklyTarget: training.weeklyTarget ?? null,
          asksDayCheck: training.preferences.askDayCheck,
          waterMl: water[today] ?? 0,
          activity,
        })
      : undefined,
    dispatch: training.dispatch,
    onStartWorkout: startWorkoutByVoice,
    onError: (message) => {
      setVoiceOn(false);
      setVoiceError(message);
    },
    onSpeechError: setVoiceError,
  });
  const changeAvatar = (next: string | null) => {
    storage.saveAvatar(next);
    setAvatar(next);
  };
  const acceptLegal = (acceptance: LegalAcceptance) => {
    storage.saveLegal(acceptance);
    setLegal(acceptance);
  };
  const changeCoachVoice = (uri: string) => {
    storage.saveCoachVoice(uri);
    setCoachVoice(uri);
  };
  const changeVoiceName = (name: VoiceName) => {
    storage.saveVoiceName(name);
    setVoiceName(name);
  };
  const toggleVoice = () => {
    setVoiceError(undefined);
    greetRef.current = !voiceOn;
    setVoiceOn(!voiceOn);
  };
  /** Interruptor del control por voz: en la cabecera de la sesión y junto al saludo del inicio. */
  const voiceButton = <VoiceButton on={voiceOn} onToggle={toggleVoice} />;
  const changeVoiceAutoStart = (on: boolean) => {
    storage.saveVoiceAutoStart(on);
    setVoiceAutoStart(on);
  };
  // Al salir de la app el micrófono se suelta (el plugin nativo también lo hace); al volver, se enciende solo si así
  // está en Ajustes, sin volver a saludar: el saludo es al abrir la app o al prender el micrófono. Es al dejar de verse
  // la app, no al pausarse: el diálogo del permiso del micrófono la pausa.
  useEffect(() => {
    const onVisibility = () => setVoiceOn(document.visibilityState === 'visible' && voiceAutoStart);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [voiceAutoStart]);
  useEffect(installBackButton, []);
  useEffect(() => onReminderOpened(setOpenedReminder), []);
  // En Ajustes, «atrás» vuelve a Perfil (lo maneja la pantalla de Ajustes).
  useBack(() => setTab('home'), tab !== 'home' && !training.inWorkout && editing === undefined && !inSettings);

  useEffect(() => {
    const timer = setTimeout(() => setMinimumShown(true), MIN_LOADING_MS);
    return () => clearTimeout(timer);
  }, []);

  /** Los avisos se rehacen con cada cambio de plan, entrenamiento, agua o día; sin perfil se cancelan. */
  const { loaded, history } = training;
  useEffect(() => {
    if (!loaded) return;
    const reminders = profile && setup ? plannedReminders({ profile, setup, history, moved: training.movedDays, water, meals: meals.meals, checks, settings: reminderSettings, now: Date.now() }) : [];
    replaceReminders(reminders).then(
      () => setReminderError(undefined),
      () => setReminderError('No se pudieron programar los recordatorios en el teléfono.'),
    );
  }, [loaded, profile, setup, history, training.preferences.movedDays, water, meals.meals, checks, reminderSettings, today, refreshCount]);

  /**
   * Con la configuración ya hecha, si en este teléfono nunca se pidió el permiso de avisos (uno nuevo, donde la cuenta
   * traía la guía hecha), se pide ahora y, con la respuesta, se programan los avisos.
   */
  const configured = profile !== null && guide.includes('listo');
  useEffect(() => {
    if (!loaded || !configured) return;
    askNotificationsIfNeeded().then(
      (asked) => asked && setRefreshCount((count) => count + 1),
      () => setReminderError('No se pudo pedir el permiso de avisos.'),
    );
  }, [loaded, configured]);

  const completeGuide = (step: GuideStep) => {
    setGuide((current) => {
      if (current.includes(step)) return current;
      const next = [...current, step];
      storage.saveGuide(next);
      return next;
    });
  };
  /** Vuelve a mostrar los recorridos por el inicio y por la sesión, partiendo por el inicio. */
  const replayTours = () => {
    setGuide((current) => {
      const next = current.filter((step) => !TOUR_STEPS.includes(step));
      storage.saveGuide(next);
      return next;
    });
    setInSettings(false);
    setTab('home');
  };
  const setupDone = SETUP_STEPS.filter((step) => guide.includes(step));

  /** Paso de la guía: los datos y la rutina abren su parte del perfil; las medidas, el registro de control. */
  const startSetupStep = (step: SetupStep) => {
    if (step === 'datos' || step === 'plan') setEditing(step);
    else if (step === 'medidas') setRecordingCheck(true);
    else activateNotifications();
  };

  /** Pide el permiso de avisos del sistema; con la respuesta (sí o no) se vuelven a programar los avisos. */
  const activateNotifications = () => {
    requestNotifications().then(
      () => {
        completeGuide('avisos');
        setRefreshCount((count) => count + 1);
      },
      () => setReminderError('No se pudo pedir el permiso de avisos.'),
    );
  };
  const changeReminderSettings = (next: ReminderSettings) => {
    storage.saveReminders(next);
    setReminderSettings(next);
  };

  const account = useCloudAccount({
    training,
    local: { profile, water, activity, reminders: reminderSettings, checks, legal, avatar, guide, voiceName, coachVoice, voiceAutoStart, meals: meals.meals, foods: meals.foods, savedMeals: meals.savedMeals },
    applyLocal: (data) => {
      meals.replace(data.meals, data.foods, data.savedMeals);
      if (data.legal) acceptLegal(data.legal);
      changeAvatar(data.avatar);
      storage.saveGuide(data.guide);
      setGuide(data.guide);
      changeVoiceName(data.voiceName);
      if (data.coachVoice) changeCoachVoice(data.coachVoice);
      changeVoiceAutoStart(data.voiceAutoStart);
      if (data.profile) storage.saveProfile(data.profile);
      storage.saveWater(data.water);
      storage.saveActivity(data.activity);
      storage.saveReminders(data.reminders);
      storage.saveChecks(data.checks);
      setProfile(data.profile);
      setWater(data.water);
      setActivity(data.activity);
      setReminderSettings(data.reminders);
      setChecks(data.checks);
    },
    // Se llama al entrar otra cuenta, cuando `clearPhone` (definida más abajo) ya existe.
    clearPhone: () => clearPhone(),
  });

  /** Arrastrar hacia abajo desde arriba: trae lo de la cuenta y vuelve a programar los avisos. */
  const refresh = async () => {
    await account.refresh();
    setRefreshCount((count) => count + 1);
  };

  const changeActivity = (day: string, level: ActivityLevel) => {
    const next = { ...activity, [day]: level };
    storage.saveActivity(next);
    setActivity(next);
  };

  const changeChecks = (next: BodyCheck[]) => {
    storage.saveChecks(next);
    setChecks(next);
  };

  const saveProfile = (next: Profile, section: ProfileSection) => {
    storage.saveProfile(next);
    setProfile(next);
    setEditing(undefined);
    if (inSetup) completeGuide(section);
  };

  /** Un control nuevo también actualiza el peso del perfil (meta de agua y calorías). */
  const saveCheck = (check: BodyCheck) => {
    changeChecks(sortChecks([...checks, check]));
    if (profile && profile.weightKg !== check.weightKg) {
      const next = { ...profile, weightKg: check.weightKg };
      storage.saveProfile(next);
      setProfile(next);
    }
  };

  /** Siempre el agua más reciente, para las respuestas que llegan de la notificación fuera de un renderizado. */
  const waterRef = useRef(water);
  waterRef.current = water;

  /** Suma vasos a la meta de cada día en que se tomaron: lo que se tome de más no se registra. */
  const addGlasses = (moments: number[]) => {
    if (!profile || moments.length === 0) return;
    const goal = waterGoalMl(profile);
    const next = { ...waterRef.current };
    for (const moment of moments) {
      const day = todayInChile(new Date(moment));
      const drunk = next[day] ?? 0;
      // Si la meta bajó (un control con menos peso), lo ya registrado no se recorta.
      next[day] = Math.max(drunk, Math.min(goal, drunk + GLASS_ML));
    }
    storage.saveWater(next);
    setWater(next);
  };

  /**
   * Al abrir la app o volver a ella: se cuentan los «Sí» dados en la notificación con la app cerrada y, si quedó un
   * aviso de agua sin responder en la barra, se pregunta aquí.
   */
  const countAnswers = () => {
    takeWaterAnswers()
      .then((answers) => addGlasses(answers.filter((answer) => answer.drank).map((answer) => answer.at)))
      .catch(() => setReminderError('No se pudieron leer las respuestas de los avisos de agua.'));
  };
  const takeAnswers = () => {
    countAnswers();
    takeShownWaterReminders()
      .then((count) => setWaterQuestions((current) => current + count))
      .catch(() => setReminderError('No se pudieron revisar los avisos de agua.'));
  };

  useEffect(() => {
    if (!loaded || !profile) return;
    takeAnswers();
    const resume = NativeApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) takeAnswers();
    });
    // Respondido desde la barra con la app abierta: se cuenta ya, sin tocar los demás avisos que siguen en la barra.
    const stopAnswered = onWaterAnswered(countAnswers);
    return () => {
      void resume.then((handle) => handle.remove());
      stopAnswered();
    };
    // Con cada perfil nuevo se vuelve a leer; `takeAnswers` usa el agua de ese momento.
  }, [loaded, profile]);

  /** Aviso tocado: abre su pestaña y, si es de agua, pregunta si se tomó el vaso. */
  useEffect(() => {
    if (!openedReminder) return;
    setTab(openedReminder.target);
    if (openedReminder.asksWater) setWaterQuestions((current) => current + 1);
    setOpenedReminder(undefined);
  }, [openedReminder]);

  /**
   * Calorías de una sesión para el resumen, el detalle del día y la revisión, con el peso de esa fecha: así no cambian
   * las de sesiones pasadas al registrar un control nuevo.
   */
  const weightKg = profile?.weightKg;
  const kcalOf = useMemo(
    () =>
      weightKg === undefined
        ? undefined
        : (session: Session) => {
            const at = session.finishedAt ?? Date.now();
            return sessionKcal(session, at, weightOn(checks, at) ?? weightKg);
          },
    [weightKg, checks],
  );

  /** Retoma la sesión de hoy terminada antes de tiempo: primero sale del respaldo, para que no vuelva como terminada. */
  const resumeFinished = (session: Session) => {
    account
      .forgetSession(session.id)
      .then(() => training.reopenFinished(session))
      .then(() => setResumeError(undefined))
      .catch(() => setResumeError('No se pudo retomar la sesión. Revisa tu conexión e intenta de nuevo.'));
  };

  /** Deja el teléfono sin perfil, agua ni entrenamientos, como recién instalado. */
  const clearPhone = async () => {
    await training.clearData();
    await discardWaterAnswers();
    storage.clear();
    setWaterQuestions(0);
    setProfile(null);
    setWater({});
    setActivity({});
    setChecks([]);
    meals.replace({}, [], []);
    setReminderSettings(DEFAULT_REMINDERS);
    setVoiceName(DEFAULT_VOICE_NAME);
    setCoachVoice(null);
    setVoiceAutoStart(false);
    setVoiceOn(false);
    setLegal(null);
    setAvatar(null);
    // Si quedara en memoria, se respaldaría en la próxima cuenta y su configuración se daría por hecha.
    setGuide([]);
    setTab('home');
  };

  /**
   * Al salir nada se borra del teléfono: si vuelve a entrar la misma cuenta, sigue todo como estaba; si entra otra, recién
   * ahí se vacía (ver `useCloudAccount`). Por eso antes se respalda todo, con la sesión en curso en pausa para que no
   * corra su tiempo; si no se puede respaldar, se avisa y se sale solo con `force`.
   */
  const signOut = async (force: boolean) => {
    const current = training.session;
    const kept = current && current.finishedAt === undefined && current.pausedAt === undefined ? sessionReducer(current, { type: 'pause', now: Date.now() }) : current;
    if (kept !== current) training.setSession(kept);
    if (!force) {
      try {
        await account.backupNow(kept);
      } catch {
        throw new UnsavedDataError(
          'No se pudo subir a tu cuenta lo último que hiciste. Queda en este teléfono, pero si después entra otra cuenta, eso se borra. Revisa tu conexión.',
        );
      }
    }
    await account.signOut();
  };

  /** Si al confirmar se eligió otra cuenta, el teléfono quedó sin cuenta: se vacía igual que al salir. */
  const deleteAccount = async (password?: string) => {
    try {
      await account.deleteAccount(password);
    } catch (error) {
      if (error instanceof OtherAccountError) await clearPhone();
      throw error;
    }
    await clearPhone();
  };

  const renderScreen = () => {
    // Al entrar se espera lo de la cuenta: si no, se pedirían términos y configuración que ya están respaldados.
    if (!minimumShown || !training.loaded || !account.checked || account.restoring) return <LoadingScreen name="FitCoach" />;
    // Los términos van antes de la cuenta: con ella los datos de salud se respaldan en la nube (Ley 19.628 y 21.719).
    if (!isCurrent(legal)) return <LegalScreen onAccept={() => acceptLegal({ version: LEGAL_VERSION, acceptedAt: Date.now() })} />;
    if (account.required && !account.user) return <AuthScreen account={account} />;
    // El teléfono está vacío, así que no hay nada que perder al salir.
    if (account.restoreFailed) return <RestoreFailedScreen onRetry={account.refresh} onSignOut={() => signOut(true)} />;
    // Sin perfil y con la guía ya hecha (p. ej. una cuenta sin datos guardados), se piden los datos directamente.
    const section = editing ?? (!profile && !inSetup ? 'datos' : undefined);
    if (section) {
      return (
        <Onboarding
          key={section}
          initial={profile ?? undefined}
          section={section}
          onDone={(next) => saveProfile(next, section)}
          onCancel={editing ? () => setEditing(undefined) : undefined}
        />
      );
    }
    if (inSetup && !guide.includes('bienvenida')) return <WelcomeScreen onContinue={() => completeGuide('bienvenida')} />;
    if (inSetup || !profile) {
      // Después de los datos siempre hay perfil, así que las medidas tienen un peso del que partir.
      return (
        <>
          <SetupGuide done={setupDone} onStart={startSetupStep} onFinish={() => completeGuide('listo')} />
          {recordingCheck && profile && (
            <BodyCheckSheet
              weightKg={profile.weightKg}
              sex={profile.sex}
              onSave={(check) => {
                saveCheck(check);
                setRecordingCheck(false);
                completeGuide('medidas');
              }}
              onClose={() => setRecordingCheck(false)}
            />
          )}
        </>
      );
    }
    if (sessionOnScreen(training, setup)) {
      return (
        <>
          <SessionScreens training={training} setup={setup} headerAction={voiceButton} />
          {training.inWorkout && !training.session?.finishedAt && !guide.includes('sesion') && (
            <GuideTour stops={workoutTour(voiceName)} onDone={() => completeGuide('sesion')} />
          )}
        </>
      );
    }

    return (
      <>
        <PullToRefresh key={tab} onRefresh={refresh}>
        {tab === 'profile' && inSettings ? (
          <SettingsScreen
            profile={profile}
            preferences={training.preferences}
            unit={training.unit}
            onPreferencesChange={training.changePreferences}
            onUnitChange={training.changeUnit}
            reminders={reminderSettings}
            onRemindersChange={changeReminderSettings}
            voiceName={voiceName}
            onVoiceNameChange={changeVoiceName}
            coachVoice={coachVoice}
            onCoachVoiceChange={changeCoachVoice}
            voiceAutoStart={voiceAutoStart}
            onVoiceAutoStartChange={changeVoiceAutoStart}
            account={account}
            onExport={() =>
              exportData(
                {
                  email: account.user?.email ?? null,
                  profile,
                  water,
                  activity,
                  checks,
                  reminders: reminderSettings,
                  legal,
                  avatar,
                  voiceName,
                  coachVoice,
                  preferences: training.preferences,
                  unit: training.unit,
                  sessions: [...training.history, ...(training.session ? [training.session] : [])],
                  meals: meals.meals,
                  foods: meals.foods,
                  savedMeals: meals.savedMeals,
                },
                today,
              )
            }
            onDelete={account.user ? deleteAccount : clearPhone}
            onReplayGuide={replayTours}
            onBack={() => setInSettings(false)}
          />
        ) : tab === 'profile' ? (
          <ProfileScreen
            profile={profile}
            today={today}
            avatar={avatar}
            accountPhoto={account.user?.photoUrl ?? null}
            onAvatarChange={changeAvatar}
            onEdit={setEditing}
            onOpenSettings={() => setInSettings(true)}
            onSignOut={account.user ? signOut : undefined}
          />
        ) : tab === 'stats' ? (
          <StatsScreen training={training} profile={profile} checks={checks} onSaveCheck={saveCheck} />
        ) : tab === 'meals' ? (
          <MealsScreen meals={meals} today={today} />
        ) : tab === 'health' ? (
          <HealthScreen
            profile={profile}
            today={today}
            now={training.now}
            history={training.history}
            activeSession={training.session}
            waterMl={water[today] ?? 0}
            meals={meals.meals}
            activity={activity}
            checks={checks}
            onActivityChange={changeActivity}
          />
        ) : setup && training.day ? (
<TrainingHome
            training={training}
            setup={setup}
            showWeekStats={false}
            canChooseRoutine
            showWeekDetail
            userName={callName(profile)}
            onResumeFinished={resumeFinished}
            headerAction={voiceButton}
          />
        ) : (
          <NoRoutinesScreen onEdit={() => setEditing('plan')} />
        )}
        </PullToRefresh>
        <BottomNav
          tab={tab}
          tabs={TABS}
          onChange={(next) => {
            setInSettings(false);
            setTab(next);
          }}
        />
        {tab === 'home' && training.day && !guide.includes('inicio') && <GuideTour stops={HOME_TOUR} onDone={() => completeGuide('inicio')} />}
        {waterQuestions > 0 && (
          <WaterCheckSheet
            waterMl={Math.min(water[today] ?? 0, waterGoalMl(profile))}
            goalMl={waterGoalMl(profile)}
            pending={waterQuestions}
            onDrank={() => {
              addGlasses([Date.now()]);
              setWaterQuestions((count) => count - 1);
            }}
            onClose={() => setWaterQuestions(0)}
          />
        )}
      </>
    );
  };

  return (
    <HumanCoachContext value={false}>
    <SessionKcalContext value={kcalOf}>
      {(training.storageError ?? reminderError ?? resumeError) ? (
        <p className="alert" role="alert">
          {training.storageError ?? reminderError ?? resumeError}
        </p>
      ) : discardedData ? (
        <button type="button" className="alert alert-dismiss" role="alert" onClick={() => setDiscardedData(false)}>
          Algunos datos guardados en el teléfono estaban dañados y se restablecieron. Lo respaldado en tu cuenta se mantiene.{' '}
          <span className="muted">Toca para cerrar.</span>
        </button>
      ) : (
        voiceError && (
          // El aviso del control por voz tapa la cabecera de la sesión: se cierra al tocarlo.
          <button type="button" className="alert alert-dismiss" role="alert" onClick={() => setVoiceError(undefined)}>
            {voiceError} <span className="muted">Toca para cerrar.</span>
          </button>
        )
      )}
      {renderScreen()}
    </SessionKcalContext>
    </HumanCoachContext>
  );
}
