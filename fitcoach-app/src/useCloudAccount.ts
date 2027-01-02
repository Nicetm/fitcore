import { isStaleUnstarted } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import type { Training } from '@fitcore/training/ui/useTraining';
import { useEffect, useRef, useState } from 'react';
import {
  cloudAvailable,
  currentCloudUser,
  deleteCloudAccount,
  deleteCloudSession,
  OtherAccountError,
  readCloud,
  signOutOfCloud,
  writeCloudData,
  writeCloudMeals,
  writeCloudSessions,
  type CloudData,
  type CloudUser,
} from './cloud';
import { storage } from './storage';
import { mergeSynced, nextBase, sameValue, type SyncedSettings } from './domain/syncMerge';
import { mergeChecks, type BodyCheck } from './domain/bodyChecks';
import { mergeById, mergeMealLogs, type Food, type FoodEntry, type MealLog, type SavedMeal } from './domain/meals';
import { ALL_GUIDE_STEPS, mergeGuide, type GuideStep } from './domain/guide';
import { isCurrent, newestAcceptance, type LegalAcceptance } from './domain/legal';
import type { VoiceName } from './domain/voice';
import type { ReminderSettings } from './domain/reminders';
import type { ActivityLog, Profile, WaterLog } from './domain/types';

/** Lo que la app guarda fuera del entrenamiento y que la cuenta puede traer de vuelta. */
export interface LocalData {
  profile: Profile | null;
  water: WaterLog;
  /** Cómo fue cada día elegido en Salud. */
  activity: ActivityLog;
  reminders: ReminderSettings;
  checks: BodyCheck[];
  legal: LegalAcceptance | null;
  /** Foto de perfil elegida en la app. */
  avatar: string | null;
  /** Pasos de la guía de primer uso ya hechos. */
  guide: GuideStep[];
  /** Control por voz: nombre del coach, voz elegida y si se enciende al abrir la app. */
  voiceName: VoiceName;
  coachVoice: string | null;
  voiceAutoStart: boolean;
  /** Lo comido por día, los alimentos creados o traídos por la persona y sus comidas guardadas. */
  meals: MealLog;
  foods: Food[];
  savedMeals: SavedMeal[];
}

interface CloudAccountInput {
  training: Training;
  local: LocalData;
  /** Reemplaza en el teléfono el perfil, el agua y los recordatorios por los que vienen de la cuenta. */
  applyLocal: (data: LocalData) => void;
  /** Deja el teléfono sin datos: entró otra cuenta que la dueña de lo que hay en él. */
  clearPhone: () => Promise<void>;
}

export type BackupStatus = 'syncing' | 'saved' | 'error';

/** Lo que trae la cuenta de lo que se junta campo por campo; lo que no trae queda sin valor. */
function remoteSettings(data: CloudData | null): Partial<SyncedSettings> {
  if (!data) return {};
  return {
    profile: data.profile,
    reminders: data.reminders,
    voiceName: data.voiceName,
    coachVoice: data.coachVoice,
    voiceAutoStart: data.voiceAutoStart,
    preferences: data.preferences,
    unit: data.unit,
  };
}

/** Por día se queda lo más alto entre los dos registros de agua. */
function mergeWater(a: WaterLog, b: WaterLog): WaterLog {
  const merged = { ...a };
  for (const [day, ml] of Object.entries(b)) merged[day] = Math.max(merged[day] ?? 0, ml);
  return merged;
}

/**
 * Cuenta obligatoria de FitCoach con respaldo en Firebase. Al entrar (o al abrir la app con la sesión iniciada)
 * junta lo del teléfono y lo de la cuenta: en un teléfono sin perfil se trae todo lo respaldado; con perfil,
 * manda el del teléfono. En ambos casos se suman las sesiones y el agua de cada día. Después, cada cambio se
 * copia a la cuenta.
 */
export function useCloudAccount({ training, local, applyLocal, clearPhone }: CloudAccountInput) {
  /** Ya se sabe si hay una sesión iniciada en este teléfono. */
  const [checked, setChecked] = useState(!cloudAvailable);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<BackupStatus>('syncing');
  const [synced, setSynced] = useState(false);
  /** Sesiones que ya están en la cuenta, para subir solo las nuevas. */
  const uploaded = useRef(new Set<string>());
  /** Lo comido por día tal como está en la cuenta (en JSON), para subir solo los días que cambiaron. */
  const uploadedMeals = useRef(new Map<string, string>());
  /** Sesión en curso respaldada, para sacarla del respaldo si se descarta. */
  const activeId = useRef<string | undefined>(undefined);
  /**
   * Recién se entró: falta juntar con la cuenta. Se hace en un efecto, después de que el teléfono se vació si entró
   * otra cuenta, para que `sync` vea el teléfono como quedó y no suba a esta cuenta lo de la anterior.
   */
  const [pendingSync, setPendingSync] = useState(false);
  const { loaded, history, preferences, unit } = training;

  const fail = () => setStatus('error');
  /** Aceptó los términos vigentes: recién ahí se sube algo a la cuenta. */
  const consented = isCurrent(local.legal);

  const sync = async (signedIn: CloudUser) => {
    setStatus('syncing');
    const cloud = await readCloud(signedIn.uid);
    // Una sesión vieja sin series quedó en la cuenta sin terminar: se saca del respaldo en vez de traerla de vuelta.
    if (cloud.active && isStaleUnstarted(cloud.active, Date.now())) {
      await deleteCloudSession(signedIn.uid, cloud.active.id);
      cloud.active = undefined;
    }
    // Lo que se guarda como un solo valor se junta campo por campo: el teléfono que no cambió algo toma lo que cambió el
    // otro, y el que lo cambió lo conserva. Así un teléfono con datos viejos no pisa los cambios de otro.
    const remote = remoteSettings(cloud.data);
    const settings = mergeSynced({ profile: local.profile, reminders: local.reminders, voiceName: local.voiceName, coachVoice: local.coachVoice, voiceAutoStart: local.voiceAutoStart, preferences, unit }, remote, storage.loadSyncBase());
    storage.saveSyncBase(nextBase(remote, settings));
    await training.restoreData({
      sessions: cloud.sessions,
      active: cloud.active,
      preferences: sameValue(settings.preferences, preferences) ? undefined : settings.preferences,
      unit: settings.unit === unit ? undefined : settings.unit,
    });
    const water = mergeWater(local.water, cloud.data?.water ?? {});
    // Por día manda lo elegido en el teléfono.
    const activity = { ...cloud.data?.activity, ...local.activity };
    const checks = mergeChecks(local.checks, cloud.data?.checks ?? []);
    const legal = newestAcceptance(local.legal, cloud.data?.legal);
    // La foto del teléfono manda; si este no tiene, se trae la del respaldo.
    const avatar = local.avatar ?? cloud.data?.avatar ?? null;
    // Un respaldo con perfil pero sin la guía es de antes de que existiera: esa persona ya configuró la app.
    const cloudGuide = cloud.data ? (cloud.data.guide ?? ALL_GUIDE_STEPS) : [];
    const guide = mergeGuide(local.guide, cloudGuide);
    const meals = mergeMealLogs(local.meals, cloud.meals);
    const foods = mergeById(local.foods, cloud.data?.foods ?? []);
    const savedMeals = mergeById(local.savedMeals, cloud.data?.savedMeals ?? []);
    // Lo que ya está en la cuenta; el efecto de las comidas sube solo los días que difieran.
    uploadedMeals.current = new Map(Object.entries(cloud.meals).map(([day, entries]) => [day, JSON.stringify(entries)]));
    applyLocal({
      ...local,
      profile: settings.profile,
      reminders: settings.reminders,
      voiceName: settings.voiceName,
      coachVoice: settings.coachVoice,
      voiceAutoStart: settings.voiceAutoStart,
      water,
      activity,
      checks,
      legal,
      avatar,
      guide,
      meals,
      foods,
      savedMeals,
    });
    const inCloud = new Set(cloud.sessions.map((session) => session.id));
    // Sin aceptar los términos vigentes no se sube nada; lo del teléfono queda pendiente para cuando acepte.
    if (isCurrent(legal)) {
      await writeCloudSessions(signedIn.uid, history.filter((session) => !inCloud.has(session.id)));
      uploaded.current = new Set([...inCloud, ...history.map((session) => session.id)]);
    } else {
      uploaded.current = inCloud;
    }
    setSynced(true);
    setStatus('saved');
  };

  /** Con la sesión ya iniciada en el teléfono, se junta lo de la cuenta apenas carga. */
  useEffect(() => {
    if (!loaded || !cloudAvailable) return;
    currentCloudUser()
      .then((signedIn) => {
        if (signedIn) storage.saveAccount(signedIn.uid);
        setUser(signedIn);
        setChecked(true);
        if (signedIn) return sync(signedIn);
      })
      .catch(() => {
        setChecked(true);
        fail();
      });
    // Solo al terminar de cargar: `sync` usa lo que hay en el teléfono en ese momento.
  }, [loaded]);

  /** Lo del teléfono tal como se guarda en la cuenta; no hay nada que guardar sin perfil. */
  const cloudData = (): CloudData | undefined =>
    local.profile
      ? {
          profile: local.profile,
          water: local.water,
          activity: local.activity,
          reminders: local.reminders,
          checks: local.checks,
          ...(local.legal && { legal: local.legal }),
          ...(local.avatar && { avatar: local.avatar }),
          guide: local.guide,
          voiceName: local.voiceName,
          ...(local.coachVoice && { coachVoice: local.coachVoice }),
          voiceAutoStart: local.voiceAutoStart,
          foods: local.foods,
          savedMeals: local.savedMeals,
          preferences,
          unit,
          updatedAt: Date.now(),
        }
      : undefined;

  /** Cada cambio de perfil, agua, tipo de día, recordatorios o preferencias se copia a la cuenta. */
  useEffect(() => {
    const data = cloudData();
    if (!user || !synced || !consented || !data) return;
    setStatus('syncing');
    writeCloudData(user.uid, data).then(() => {
      storage.saveSyncBase(remoteSettings(data));
      setStatus('saved');
    }, fail);
  }, [user, synced, local.profile, local.water, local.activity, local.reminders, local.checks, local.legal, local.avatar, local.guide, local.voiceName, local.coachVoice, local.voiceAutoStart, local.foods, local.savedMeals, preferences, unit]);

  /** Días de comidas del teléfono que no están iguales en la cuenta. */
  const changedMealDays = (): [string, FoodEntry[]][] =>
    Object.entries(local.meals).filter(([day, entries]) => uploadedMeals.current.get(day) !== JSON.stringify(entries));

  /** Cada día de comidas que cambia se sube a la cuenta. */
  useEffect(() => {
    if (!user || !synced || !consented) return;
    const changed = changedMealDays();
    if (changed.length === 0) return;
    changed.forEach(([day, entries]) => uploadedMeals.current.set(day, JSON.stringify(entries)));
    writeCloudMeals(user.uid, changed).catch(() => {
      // Quedan pendientes para el próximo intento.
      changed.forEach(([day]) => uploadedMeals.current.delete(day));
      fail();
    });
  }, [user, synced, consented, local.meals]);

  /** Cada sesión terminada se sube a la cuenta. */
  useEffect(() => {
    if (!user || !synced || !consented) return;
    const pending = history.filter((session) => !uploaded.current.has(session.id));
    if (pending.length === 0) return;
    pending.forEach((session) => uploaded.current.add(session.id));
    writeCloudSessions(user.uid, pending).catch(() => {
      // Quedan pendientes para el próximo intento.
      pending.forEach((session) => uploaded.current.delete(session.id));
      fail();
    });
  }, [user, synced, consented, history]);

  /**
   * La sesión en curso se respalda a cada cambio, para retomarla aunque se pierda el teléfono. Si desaparece sin pasar
   * al historial (se descartó sin series hechas), se saca del respaldo.
   */
  useEffect(() => {
    if (!user || !synced || !consented) return;
    const current = training.session;
    if (current) {
      activeId.current = current.id;
      writeCloudSessions(user.uid, [current]).catch(fail);
      return;
    }
    const gone = activeId.current;
    activeId.current = undefined;
    if (gone && !history.some((session) => session.id === gone)) deleteCloudSession(user.uid, gone).catch(fail);
  }, [user, synced, consented, training.session]);

  const forget = () => {
    setUser(null);
    setSynced(false);
    uploaded.current = new Set();
    uploadedMeals.current = new Map();
    activeId.current = undefined;
  };

  useEffect(() => {
    if (!user || !pendingSync) return;
    setPendingSync(false);
    sync(user).catch(fail);
  }, [user, pendingSync]);

  /**
   * Entra con Google o con correo (`signIn`); los errores de la cuenta los muestra quien llama. Si entra la misma cuenta
   * que dejó sus datos en el teléfono, siguen ahí; si entra otra, el teléfono se vacía antes de traer los suyos.
   */
  const enter = async (signIn: () => Promise<CloudUser>) => {
    const signedIn = await signIn();
    const owner = storage.loadAccount();
    if (owner !== null && owner !== signedIn.uid) await clearPhone();
    storage.saveAccount(signedIn.uid);
    setUser(signedIn);
    setPendingSync(true);
  };

  /** Sale de la cuenta; lo del teléfono queda ahí para cuando vuelva a entrar. */
  const signOut = async () => {
    await signOutOfCloud();
    forget();
  };

  /**
   * Sube ya todo lo del teléfono que falte en la cuenta, con la sesión en curso tal como debe quedar (`current`). Si
   * nunca se pudo juntar con la cuenta, primero lo intenta. Falla si no se pudo respaldar.
   */
  const backupNow = async (current: Session | undefined) => {
    if (!user) return;
    if (!synced) await sync(user);
    const data = cloudData();
    if (data) {
      await writeCloudData(user.uid, data);
      storage.saveSyncBase(remoteSettings(data));
    }
    const pending = history.filter((session) => !uploaded.current.has(session.id));
    await writeCloudSessions(user.uid, current ? [...pending, current] : pending);
    pending.forEach((session) => uploaded.current.add(session.id));
    const changed = changedMealDays();
    await writeCloudMeals(user.uid, changed);
    changed.forEach(([day, entries]) => uploadedMeals.current.set(day, JSON.stringify(entries)));
    setStatus('saved');
  };

  /** Vuelve a juntar lo de la cuenta: trae lo hecho en otro teléfono. Sin cuenta no hay nada que traer. */
  const refresh = async () => {
    if (user) await sync(user).catch(fail);
  };

  /**
   * Saca una sesión del respaldo (se retomó y se volverá a subir al terminarla). Si no, al juntar con la cuenta
   * volvería a aparecer como terminada.
   */
  const forgetSession = async (id: string) => {
    if (!user) return;
    await deleteCloudSession(user.uid, id);
    uploaded.current.delete(id);
  };
  /** Borra lo respaldado y la cuenta; con correo pide la clave (`password`) para confirmar quién es. */
  const deleteAccount = async (password?: string) => {
    if (!user) return;
    try {
      await deleteCloudAccount(user, password);
    } catch (error) {
      if (error instanceof OtherAccountError) forget();
      throw error;
    }
    forget();
  };

  /** Con sesión iniciada, se está trayendo lo de la cuenta por primera vez. */
  const restoring = user !== null && !synced && status !== 'error';
  /** No se pudo traer lo de la cuenta: con el teléfono vacío no se sigue, para no crear un perfil que pise el respaldo. */
  const restoreFailed = user !== null && !synced && status === 'error' && local.profile === null;
  return { required: cloudAvailable, checked, user, status, restoring, restoreFailed, enter, signOut, backupNow, deleteAccount, refresh, forgetSession };
}

export type CloudAccount = ReturnType<typeof useCloudAccount>;
