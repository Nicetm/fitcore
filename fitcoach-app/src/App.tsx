import { App as NativeApp } from '@capacitor/app';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { todayInChile } from '@fitcore/shared/membership';
import { BottomNav, type Tab } from '@fitcore/training/ui/BottomNav';
import { HumanCoachContext } from '@fitcore/training/ui/coach';
import { sessionOnScreen, SessionScreens, TrainingHome } from '@fitcore/training/ui/TrainingScreens';
import { installBackButton, useBack } from '@fitcore/training/ui/useBack';
import { useTraining } from '@fitcore/training/ui/useTraining';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sortChecks, type BodyCheck } from './domain/bodyChecks';
import { GLASS_ML, waterGoalMl } from './domain/health';
import { buildSetup } from './domain/plan';
import { DEFAULT_REMINDERS, plannedReminders, type ReminderSettings } from './domain/reminders';
import type { Profile, WaterLog } from './domain/types';
import { onReminderOpened, replaceReminders, takeWaterAnswers, type OpenedReminder } from './notifications';
import { storage } from './storage';
import { AuthScreen } from './ui/AuthScreen';
import { useCloudAccount } from './useCloudAccount';
import { NoRoutinesScreen } from './ui/NoRoutinesScreen';
import { Onboarding, type ProfileSection } from './ui/Onboarding';
import { ProfileScreen } from './ui/ProfileScreen';
import { PullToRefresh } from './ui/PullToRefresh';
import { StatsScreen } from './ui/StatsScreen';
import { WaterCheckSheet } from './ui/WaterCheckSheet';

const TABS: Tab[] = ['home', 'stats', 'profile'];

/** La pantalla de carga (logo + FITCOACH) se ve al menos este tiempo para que no aparezca como un destello. */
const MIN_LOADING_MS = 900;

/** FitCoach: la app es el coach. Arma el plan con el perfil y guarda todo en el teléfono. */
export function App() {
  const [profile, setProfile] = useState<Profile | null>(storage.loadProfile);
  const [water, setWater] = useState<WaterLog>(storage.loadWater);
  const [minimumShown, setMinimumShown] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  /** Parte del perfil que se está editando desde Perfil, si hay. */
  const [editing, setEditing] = useState<ProfileSection>();
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(storage.loadReminders);
  const [reminderError, setReminderError] = useState<string>();
  const [openedReminder, setOpenedReminder] = useState<OpenedReminder>();
  const [askingWater, setAskingWater] = useState(false);
  const [checks, setChecks] = useState<BodyCheck[]>(storage.loadChecks);
  /** Sube con cada recarga manual para volver a programar los avisos aunque no haya cambiado nada. */
  const [refreshCount, setRefreshCount] = useState(0);
  const setup = useMemo(() => (profile ? buildSetup(profile) : undefined), [profile]);
  const training = useTraining(setup);
  const today = todayInChile(new Date(training.now));

  useEffect(installBackButton, []);
  useEffect(() => onReminderOpened(setOpenedReminder), []);
  useBack(() => setTab('home'), tab !== 'home' && !training.inWorkout && editing === undefined);

  useEffect(() => {
    const timer = setTimeout(() => setMinimumShown(true), MIN_LOADING_MS);
    return () => clearTimeout(timer);
  }, []);

  /** Los avisos se rehacen con cada cambio de plan, entrenamiento, agua o día; sin perfil se cancelan. */
  const { loaded, history } = training;
  useEffect(() => {
    if (!loaded) return;
    const reminders = profile && setup ? plannedReminders({ profile, setup, history, water, checks, settings: reminderSettings, now: Date.now() }) : [];
    replaceReminders(reminders).then(
      () => setReminderError(undefined),
      () => setReminderError('No se pudieron programar los recordatorios en el teléfono.'),
    );
  }, [loaded, profile, setup, history, water, checks, reminderSettings, today, refreshCount]);

  const changeReminderSettings = (next: ReminderSettings) => {
    storage.saveReminders(next);
    setReminderSettings(next);
  };

  const account = useCloudAccount({
    training,
    local: { profile, water, reminders: reminderSettings, checks },
    applyLocal: (data) => {
      if (data.profile) storage.saveProfile(data.profile);
      storage.saveWater(data.water);
      storage.saveReminders(data.reminders);
      storage.saveChecks(data.checks);
      setProfile(data.profile);
      setWater(data.water);
      setReminderSettings(data.reminders);
      setChecks(data.checks);
    },
  });

  /** Arrastrar hacia abajo desde arriba: trae lo de la cuenta y vuelve a programar los avisos. */
  const refresh = async () => {
    await account.refresh();
    setRefreshCount((count) => count + 1);
  };

  const changeChecks = (next: BodyCheck[]) => {
    storage.saveChecks(next);
    setChecks(next);
  };

  /** El peso del primer ingreso cuenta como el primer control: el siguiente toca en 4 semanas. */
  const saveProfile = (next: Profile) => {
    storage.saveProfile(next);
    setProfile(next);
    setEditing(undefined);
    if (checks.length === 0) changeChecks([{ at: Date.now(), weightKg: next.weightKg }]);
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
      next[day] = Math.min(goal, (next[day] ?? 0) + GLASS_ML);
    }
    storage.saveWater(next);
    setWater(next);
  };

  /** Respuestas «Sí» dadas en la notificación con la app cerrada: se cuentan al abrirla o volver a ella. */
  const takeAnswers = () => {
    takeWaterAnswers()
      .then((answers) => addGlasses(answers.filter((answer) => answer.drank).map((answer) => answer.at)))
      .catch(() => setReminderError('No se pudieron leer las respuestas de los avisos de agua.'));
  };

  useEffect(() => {
    if (!loaded || !profile) return;
    takeAnswers();
    const resume = NativeApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) takeAnswers();
    });
    return () => void resume.then((handle) => handle.remove());
    // Con cada perfil nuevo se vuelve a leer; `takeAnswers` usa el agua de ese momento.
  }, [loaded, profile]);

  /** Aviso de agua tocado: abre Estadísticas y pregunta si se tomó el vaso. */
  useEffect(() => {
    if (!openedReminder) return;
    setTab(openedReminder.target);
    if (openedReminder.asksWater) setAskingWater(true);
    setOpenedReminder(undefined);
  }, [openedReminder]);

  /** Deja el teléfono sin perfil, agua ni entrenamientos, como recién instalado. */
  const clearPhone = async () => {
    await training.clearData();
    storage.clear();
    setProfile(null);
    setWater({});
    setChecks([]);
    setReminderSettings(DEFAULT_REMINDERS);
    setTab('home');
  };

  /** Al salir se vacía el teléfono: quien entre después no ve ni mezcla los datos de otra cuenta. */
  const signOut = async () => {
    await account.signOut();
    await clearPhone();
  };

  const deleteAccount = async () => {
    await account.deleteAccount();
    await clearPhone();
  };

  const renderScreen = () => {
    if (!minimumShown || !training.loaded || !account.checked) return <LoadingScreen name="FitCoach" />;
    if (account.required && !account.user) return <AuthScreen account={account} />;
    if (!profile || editing) {
      // Sin perfil se recorre el primer ingreso completo; con perfil, solo la parte que se edita.
      return (
        <Onboarding
          initial={profile ?? undefined}
          section={profile ? editing : undefined}
          onDone={saveProfile}
          onCancel={profile ? () => setEditing(undefined) : undefined}
        />
      );
    }
    if (sessionOnScreen(training, setup)) return <SessionScreens training={training} setup={setup} />;

    return (
      <>
        <PullToRefresh key={tab} onRefresh={refresh}>
        {tab === 'profile' ? (
          <ProfileScreen
            profile={profile}
            today={today}
            preferences={training.preferences}
            unit={training.unit}
            onEdit={setEditing}
            onPreferencesChange={training.changePreferences}
            onUnitChange={training.changeUnit}
            reminders={reminderSettings}
            onRemindersChange={changeReminderSettings}
            account={account}
            onSignOut={signOut}
            onDelete={account.user ? deleteAccount : clearPhone}
          />
        ) : tab === 'stats' ? (
          <StatsScreen training={training} profile={profile} today={today} waterMl={water[today] ?? 0} checks={checks} onSaveCheck={saveCheck} />
        ) : setup && training.day ? (
          <TrainingHome training={training} setup={setup} showWeekStats={false} canChooseRoutine showWeekDetail />
        ) : (
          <NoRoutinesScreen onEdit={() => setEditing('plan')} />
        )}
        </PullToRefresh>
        <BottomNav tab={tab} tabs={TABS} onChange={setTab} />
        {askingWater && (
          <WaterCheckSheet
            waterMl={Math.min(water[today] ?? 0, waterGoalMl(profile))}
            goalMl={waterGoalMl(profile)}
            onDrank={() => {
              addGlasses([Date.now()]);
              setAskingWater(false);
            }}
            onClose={() => setAskingWater(false)}
          />
        )}
      </>
    );
  };

  return (
    <HumanCoachContext value={false}>
      {(training.storageError ?? reminderError) && (
        <p className="alert" role="alert">
          {training.storageError ?? reminderError}
        </p>
      )}
      {renderScreen()}
    </HumanCoachContext>
  );
}
