import type { BodyCheck } from './domain/bodyChecks';
import type { GuideStep } from './domain/guide';
import type { LegalAcceptance } from './domain/legal';
import type { Food, MealLog, SavedMeal } from './domain/meals';
import { DEFAULT_VOICE_NAME, type VoiceName } from './domain/voice';
import { DEFAULT_REMINDERS, withReminderDefaults, type ReminderSettings } from './domain/reminders';
import { migrateProfile, type StoredProfile } from './domain/profile';
import type { SyncedSettings } from './domain/syncMerge';
import type { ActivityLog, Profile, WaterLog } from './domain/types';

/**
 * Perfil, agua y ajustes de FitCoach en el teléfono; los entrenamientos se guardan aparte, como en FitCore. Con la
 * cuenta iniciada, `useCloudAccount` además los respalda en Firebase.
 */
const KEYS = {
  profile: 'fitcoach.profile',
  water: 'fitcoach.water',
  activity: 'fitcoach.activity',
  syncBase: 'fitcoach.syncBase',
  reminders: 'fitcoach.reminders',
  checks: 'fitcoach.checks',
  guide: 'fitcoach.guide',
  voiceName: 'fitcoach.voiceName',
  coachVoice: 'fitcoach.coachVoice',
  voiceAutoStart: 'fitcoach.voiceAutoStart',
  legal: 'fitcoach.legal',
  avatar: 'fitcoach.avatar',
  account: 'fitcoach.account',
  meals: 'fitcoach.meals',
  foods: 'fitcoach.foods',
  savedMeals: 'fitcoach.savedMeals',
} as const;

/** Datos guardados que no se pudieron leer: se descartaron y la app avisa (`storage.hasDiscarded`). */
const discarded: string[] = [];

/** Un valor dañado no debe impedir abrir la app: se descarta, se usa `fallback` y queda anotado para avisar. */
function read<T>(key: string, fallback: T, parse: (value: unknown) => T = (value) => value as T): T {
  const stored = localStorage.getItem(key);
  if (stored === null) return fallback;
  try {
    return parse(JSON.parse(stored));
  } catch {
    localStorage.removeItem(key);
    discarded.push(key);
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const storage = {
  loadProfile: () => read<Profile | null>(KEYS.profile, null, (stored) => migrateProfile(stored as StoredProfile)),
  saveProfile: (profile: Profile) => write(KEYS.profile, profile),
  loadWater: () => read<WaterLog>(KEYS.water, {}),
  saveWater: (water: WaterLog) => write(KEYS.water, water),
  loadActivity: () => read<ActivityLog>(KEYS.activity, {}),
  saveActivity: (activity: ActivityLog) => write(KEYS.activity, activity),
  /** Lo último que se vio en la cuenta de lo que se junta campo por campo (`mergeSynced`); sin esto, gana el teléfono. */
  loadSyncBase: () => read<Partial<SyncedSettings> | undefined>(KEYS.syncBase, undefined),
  saveSyncBase: (base: Partial<SyncedSettings>) => write(KEYS.syncBase, base),
  loadReminders: () => read<ReminderSettings>(KEYS.reminders, DEFAULT_REMINDERS, (stored) => withReminderDefaults(stored as Partial<ReminderSettings>)),
  saveReminders: (settings: ReminderSettings) => write(KEYS.reminders, settings),
  loadChecks: () => read<BodyCheck[]>(KEYS.checks, []),
  saveChecks: (checks: BodyCheck[]) => write(KEYS.checks, checks),
  loadAvatar: () => read<string | null>(KEYS.avatar, null),
  saveAvatar: (avatar: string | null) => write(KEYS.avatar, avatar),
  loadLegal: () => read<LegalAcceptance | null>(KEYS.legal, null),
  saveLegal: (acceptance: LegalAcceptance) => write(KEYS.legal, acceptance),
  loadCoachVoice: () => read<string | null>(KEYS.coachVoice, null),
  saveCoachVoice: (uri: string) => write(KEYS.coachVoice, uri),
  /** Sin elegir, el control por voz parte apagado. */
  loadVoiceAutoStart: () => read<boolean>(KEYS.voiceAutoStart, false),
  saveVoiceAutoStart: (on: boolean) => write(KEYS.voiceAutoStart, on),
  loadVoiceName: () => read<VoiceName>(KEYS.voiceName, DEFAULT_VOICE_NAME),
  saveVoiceName: (name: VoiceName) => write(KEYS.voiceName, name),
  loadGuide: () => read<GuideStep[]>(KEYS.guide, []),
  saveGuide: (done: GuideStep[]) => write(KEYS.guide, done),
  loadMeals: () => read<MealLog>(KEYS.meals, {}),
  saveMeals: (meals: MealLog) => write(KEYS.meals, meals),
  /** Alimentos creados por la persona o traídos de Open Food Facts (los de la lista vienen con la app). */
  loadFoods: () => read<Food[]>(KEYS.foods, []),
  saveFoods: (foods: Food[]) => write(KEYS.foods, foods),
  loadSavedMeals: () => read<SavedMeal[]>(KEYS.savedMeals, []),
  saveSavedMeals: (saved: SavedMeal[]) => write(KEYS.savedMeals, saved),
  /** Cuenta dueña de los datos del teléfono (`uid`); sigue guardada al cerrar sesión, para reconocerla al volver. */
  loadAccount: () => read<string | null>(KEYS.account, null),
  saveAccount: (uid: string) => write(KEYS.account, uid),
  clear: () => Object.values(KEYS).forEach((key) => localStorage.removeItem(key)),
  /** Si al leer se descartó algún dato dañado desde que se abrió la app. */
  hasDiscarded: (): boolean => discarded.length > 0,
};
