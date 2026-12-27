import type { BodyCheck } from './domain/bodyChecks';
import type { GuideStep } from './domain/guide';
import type { LegalAcceptance } from './domain/legal';
import { DEFAULT_VOICE_NAME, type VoiceName } from './domain/voice';
import { DEFAULT_REMINDERS, type ReminderSettings } from './domain/reminders';
import { migrateProfile, type StoredProfile } from './domain/profile';
import type { Profile, WaterLog } from './domain/types';

/**
 * Perfil y agua de FitCoach; los entrenamientos se guardan aparte, como en FitCore. Todo queda en el
 * teléfono: FitCoach no tiene cuenta ni servidor.
 */
const KEYS = {
  profile: 'fitcoach.profile',
  water: 'fitcoach.water',
  reminders: 'fitcoach.reminders',
  checks: 'fitcoach.checks',
  guide: 'fitcoach.guide',
  voiceName: 'fitcoach.voiceName',
  coachVoice: 'fitcoach.coachVoice',
  voiceAutoStart: 'fitcoach.voiceAutoStart',
  legal: 'fitcoach.legal',
  avatar: 'fitcoach.avatar',
} as const;

function read<T>(key: string, fallback: T): T {
  const stored = localStorage.getItem(key);
  return stored === null ? fallback : (JSON.parse(stored) as T);
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const storage = {
  loadProfile: () => {
    const stored = read<StoredProfile | null>(KEYS.profile, null);
    return stored && migrateProfile(stored);
  },
  saveProfile: (profile: Profile) => write(KEYS.profile, profile),
  loadWater: () => read<WaterLog>(KEYS.water, {}),
  saveWater: (water: WaterLog) => write(KEYS.water, water),
  loadReminders: () => read<ReminderSettings>(KEYS.reminders, DEFAULT_REMINDERS),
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
  clear: () => Object.values(KEYS).forEach((key) => localStorage.removeItem(key)),
};
