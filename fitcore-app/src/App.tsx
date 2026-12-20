import { App as NativeApp } from '@capacitor/app';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { countSets } from '@fitcore/training/domain/session';
import { BottomNav, type Tab } from '@fitcore/training/ui/BottomNav';
import { sessionOnScreen, SessionScreens, TrainingHome } from '@fitcore/training/ui/TrainingScreens';
import { installBackButton, useBack } from '@fitcore/training/ui/useBack';
import { useTraining } from '@fitcore/training/ui/useTraining';
import { useCallback, useEffect, useState } from 'react';
import { useAccount } from './account/AccountGate';
import { enablePush } from './account/notifications';
import { syncSessions } from './account/sessionSync';
import { loadSetup, type LoadedSetup, type PlanNews } from './account/setup';
import { NoPlanScreen } from './ui/NoPlanScreen';
import { PlanNewsSheet } from './ui/PlanNewsSheet';
import { ProfileScreen } from './ui/ProfileScreen';

/** La pantalla de carga (logo + FITCORE) se ve al menos este tiempo para que no aparezca como un destello. */
const MIN_LOADING_MS = 900;

/** Suma novedades que llegan antes de que el cliente cierre la hoja, sin repetir líneas. */
function mergeNews(current: PlanNews[], incoming: PlanNews[]): PlanNews[] {
  const merged = new Map(current.map((news) => [news.place, news.changes]));
  for (const { place, changes } of incoming) merged.set(place, [...new Set([...(merged.get(place) ?? []), ...changes])]);
  return [...merged].map(([place, changes]) => ({ place, changes }));
}

export function App() {
  const { account } = useAccount();
  const [setupLoaded, setSetupLoaded] = useState(false);
  const [loadedSetup, setLoadedSetup] = useState<LoadedSetup>();
  const [tab, setTab] = useState<Tab>('home');
  const [planNews, setPlanNews] = useState<PlanNews[]>([]);
  const setup = loadedSetup?.setup;
  const training = useTraining(setup);
  const { session, history, reportStorageError } = training;

  /** Sin plan descargado ni copia guardada se mantiene lo que ya se mostraba. */
  const applySetup = useCallback((result: LoadedSetup | undefined) => {
    if (!result) return;
    setLoadedSetup(result);
    if (result.news.length > 0) setPlanNews((current) => mergeNews(current, result.news));
  }, []);

  useEffect(installBackButton, []);
  useBack(() => setTab('home'), tab === 'profile' && !training.inWorkout);

  useEffect(() => {
    const minimumLoading = new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS));
    Promise.all([loadSetup(account.id), minimumLoading])
      .then(([result]) => applySetup(result))
      .catch(reportStorageError)
      .finally(() => setSetupLoaded(true));
  }, [account.id, applySetup, reportStorageError]);

  const loaded = setupLoaded && training.loaded;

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

  /** El coach ve en la web lo entrenado: cada sesión archivada se envía (y las pendientes, al abrir la app). */
  useEffect(() => {
    if (loaded) void syncSessions(history);
  }, [loaded, history]);

  const renderScreen = () => {
    if (!loaded) return <LoadingScreen name="FitCore" />;

    if (sessionOnScreen(training, setup)) return <SessionScreens training={training} setup={setup} />;

    return (
      <>
        {tab === 'profile' ? (
          <ProfileScreen
            careZones={setup?.careZones ?? []}
            homeEquipment={setup?.homeEquipment ?? []}
            onHomeEquipmentSaved={() => void loadSetup(account.id).then(applySetup).catch(reportStorageError)}
            preferences={training.preferences}
            unit={training.unit}
            onChange={training.changePreferences}
            onUnitChange={training.changeUnit}
          />
        ) : setup && training.day ? (
          <TrainingHome training={training} setup={setup} offline={loadedSetup?.offline ?? false} />
        ) : (
          <NoPlanScreen offline={loadedSetup === undefined} />
        )}
        <BottomNav tab={tab} onChange={setTab} />
        {planNews.length > 0 && <PlanNewsSheet news={planNews} sessionKept={session !== undefined && countSets(session).done > 0} onClose={() => setPlanNews([])} />}
      </>
    );
  };

  return (
    <>
      {training.storageError && (
        <p className="alert" role="alert">
          {training.storageError}
        </p>
      )}
      {renderScreen()}
    </>
  );
}
