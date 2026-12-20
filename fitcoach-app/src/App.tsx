import { Icon } from '@fitcore/brand/Icons';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { todayInChile } from '@fitcore/shared/membership';
import { useEffect, useState } from 'react';
import type { Activity, Profile, WaterLog } from './domain/types';
import { storage } from './storage';
import { Onboarding } from './ui/Onboarding';
import { ProfileScreen } from './ui/ProfileScreen';
import { TodayScreen } from './ui/TodayScreen';

type Tab = 'hoy' | 'perfil';

/** Tiempo que se muestra la pantalla de carga con el logo al abrir la app. */
const SPLASH_MS = 1500;

/** FitCoach: todo se guarda en el teléfono; sin perfil, la app empieza por conocer al usuario. */
export function App() {
  const [splash, setSplash] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(storage.loadProfile);
  const [activities, setActivities] = useState<Activity[]>(storage.loadActivities);
  const [water, setWater] = useState<WaterLog>(storage.loadWater);
  const [tab, setTab] = useState<Tab>('hoy');
  const [editing, setEditing] = useState(false);
  const today = todayInChile();

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const saveProfile = (next: Profile) => {
    storage.saveProfile(next);
    setProfile(next);
    setEditing(false);
  };

  const changeActivities = (next: Activity[]) => {
    storage.saveActivities(next);
    setActivities(next);
  };

  const addWater = (ml: number) => {
    const next = { ...water, [today]: (water[today] ?? 0) + ml };
    storage.saveWater(next);
    setWater(next);
  };

  const deleteAll = () => {
    storage.clear();
    setProfile(null);
    setActivities([]);
    setWater({});
    setTab('hoy');
  };

  if (splash) return <LoadingScreen name="FitCoach" />;
  if (!profile || editing) {
    return <Onboarding initial={profile ?? undefined} onDone={saveProfile} onCancel={profile ? () => setEditing(false) : undefined} />;
  }

  return (
    <>
      {tab === 'hoy' ? (
        <TodayScreen
          profile={profile}
          today={today}
          activities={activities}
          waterMl={water[today] ?? 0}
          onAddActivity={(activity) => changeActivities([...activities, activity])}
          onRemoveActivity={(id) => changeActivities(activities.filter((activity) => activity.id !== id))}
          onAddWater={addWater}
        />
      ) : (
        <ProfileScreen profile={profile} today={today} onEdit={() => setEditing(true)} onDeleteAll={deleteAll} />
      )}
      <nav className="bottom-nav" aria-label="Secciones">
        <button type="button" className={tab === 'hoy' ? 'is-on' : undefined} aria-current={tab === 'hoy' ? 'page' : undefined} onClick={() => setTab('hoy')}>
          <Icon name="home" size="md" />
          Hoy
        </button>
        <button
          type="button"
          className={tab === 'perfil' ? 'is-on' : undefined}
          aria-current={tab === 'perfil' ? 'page' : undefined}
          onClick={() => setTab('perfil')}
        >
          <Icon name="user" size="md" />
          Perfil
        </button>
      </nav>
    </>
  );
}
