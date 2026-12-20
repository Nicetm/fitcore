import type { BodyCheck } from './domain/bodyChecks';
import { DEFAULT_REMINDERS, type ReminderSettings } from './domain/reminders';
import type { Profile, WaterLog } from './domain/types';

/**
 * Perfil y agua de FitCoach; los entrenamientos se guardan aparte, como en FitCore. Todo queda en el
 * teléfono: FitCoach no tiene cuenta ni servidor.
 */
const KEYS = { profile: 'fitcoach.profile', water: 'fitcoach.water', reminders: 'fitcoach.reminders', checks: 'fitcoach.checks' } as const;

function read<T>(key: string, fallback: T): T {
  const stored = localStorage.getItem(key);
  return stored === null ? fallback : (JSON.parse(stored) as T);
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const storage = {
  loadProfile: () => read<Profile | null>(KEYS.profile, null),
  saveProfile: (profile: Profile) => write(KEYS.profile, profile),
  loadWater: () => read<WaterLog>(KEYS.water, {}),
  saveWater: (water: WaterLog) => write(KEYS.water, water),
  loadReminders: () => read<ReminderSettings>(KEYS.reminders, DEFAULT_REMINDERS),
  saveReminders: (settings: ReminderSettings) => write(KEYS.reminders, settings),
  loadChecks: () => read<BodyCheck[]>(KEYS.checks, []),
  saveChecks: (checks: BodyCheck[]) => write(KEYS.checks, checks),
  clear: () => Object.values(KEYS).forEach((key) => localStorage.removeItem(key)),
};
