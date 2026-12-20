import type { Training } from '@fitcore/training/ui/useTraining';
import { useEffect, useRef, useState } from 'react';
import {
  cloudAvailable,
  currentCloudUser,
  isSignInCanceled,
  readCloud,
  signInToCloud,
  signOutOfCloud,
  writeCloudData,
  writeCloudSessions,
  type CloudData,
  type CloudUser,
} from './cloud';
import type { ReminderSettings } from './domain/reminders';
import type { Profile, WaterLog } from './domain/types';

/** Lo que la app guarda fuera del entrenamiento y que el respaldo puede traer de vuelta. */
export interface LocalData {
  profile: Profile | null;
  water: WaterLog;
  reminders: ReminderSettings;
}

interface CloudBackupInput {
  training: Training;
  local: LocalData;
  /** Reemplaza en el teléfono el perfil, el agua y los recordatorios por los que vienen del respaldo. */
  applyLocal: (data: LocalData) => void;
}

export type BackupStatus = 'off' | 'syncing' | 'saved' | 'error';

/** Por día se queda lo más alto entre los dos registros de agua. */
function mergeWater(a: WaterLog, b: WaterLog): WaterLog {
  const merged = { ...a };
  for (const [day, ml] of Object.entries(b)) merged[day] = Math.max(merged[day] ?? 0, ml);
  return merged;
}

/**
 * Respaldo opcional con Google. Al entrar (o al abrir la app con la sesión iniciada) junta lo del teléfono y lo
 * de la cuenta: en un teléfono sin perfil se trae todo lo respaldado; con perfil, manda el del teléfono, y
 * en ambos casos se suman las sesiones y el agua de cada día. Después, cada cambio se copia a la cuenta.
 */
export function useCloudBackup({ training, local, applyLocal }: CloudBackupInput) {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<BackupStatus>('off');
  const [synced, setSynced] = useState(false);
  /** Sesiones que ya están en la cuenta, para subir solo las nuevas. */
  const uploaded = useRef(new Set<string>());
  const { loaded, history, preferences, unit } = training;

  const fail = () => setStatus('error');

  const sync = async (signedIn: CloudUser) => {
    setStatus('syncing');
    const cloud = await readCloud(signedIn.uid);
    const fromCloud = local.profile === null && cloud.data !== null;
    await training.restoreData({
      sessions: cloud.sessions,
      preferences: fromCloud ? cloud.data?.preferences : undefined,
      unit: fromCloud ? cloud.data?.unit : undefined,
    });
    const water = mergeWater(local.water, cloud.data?.water ?? {});
    applyLocal(
      fromCloud && cloud.data
        ? { profile: cloud.data.profile, water, reminders: cloud.data.reminders }
        : { ...local, water },
    );
    const inCloud = new Set(cloud.sessions.map((session) => session.id));
    await writeCloudSessions(signedIn.uid, history.filter((session) => !inCloud.has(session.id)));
    uploaded.current = new Set([...inCloud, ...history.map((session) => session.id)]);
    setSynced(true);
    setStatus('saved');
  };

  /** Con la sesión de Google ya iniciada, se junta lo de la cuenta apenas carga el teléfono. */
  useEffect(() => {
    if (!loaded || !cloudAvailable) return;
    currentCloudUser()
      .then((signedIn) => {
        setUser(signedIn);
        if (signedIn) return sync(signedIn);
      })
      .catch(fail);
    // Solo al terminar de cargar: `sync` usa lo que hay en el teléfono en ese momento.
  }, [loaded]);

  /** Cada cambio de perfil, agua, recordatorios o preferencias se copia a la cuenta. */
  useEffect(() => {
    if (!user || !synced || !local.profile) return;
    const data: CloudData = { profile: local.profile, water: local.water, reminders: local.reminders, preferences, unit, updatedAt: Date.now() };
    setStatus('syncing');
    writeCloudData(user.uid, data).then(() => setStatus('saved'), fail);
  }, [user, synced, local.profile, local.water, local.reminders, preferences, unit]);

  /** Cada sesión terminada se sube a la cuenta. */
  useEffect(() => {
    if (!user || !synced) return;
    const pending = history.filter((session) => !uploaded.current.has(session.id));
    if (pending.length === 0) return;
    pending.forEach((session) => uploaded.current.add(session.id));
    writeCloudSessions(user.uid, pending).catch(() => {
      // Quedan pendientes para el próximo intento.
      pending.forEach((session) => uploaded.current.delete(session.id));
      fail();
    });
  }, [user, synced, history]);

  const connect = async () => {
    let signedIn: CloudUser | undefined;
    try {
      signedIn = await signInToCloud();
    } catch (error) {
      // Cerrar la ventana de Google sin elegir cuenta no es un error.
      if (!isSignInCanceled(error)) fail();
      return;
    }
    setUser(signedIn);
    await sync(signedIn).catch(fail);
  };

  const disconnect = async () => {
    await signOutOfCloud();
    setUser(null);
    setSynced(false);
    setStatus('off');
    uploaded.current = new Set();
  };

  return { available: cloudAvailable, user, status, connect, disconnect };
}

export type CloudBackup = ReturnType<typeof useCloudBackup>;
