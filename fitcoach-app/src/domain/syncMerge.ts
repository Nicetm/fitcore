import type { Preferences, WeightUnit } from '@fitcore/training/domain/types';
import type { ReminderSettings } from './reminders';
import type { Profile } from './types';
import type { VoiceName } from './voice';

/**
 * Lo que el teléfono y la cuenta guardan como un solo valor cada uno, sin fusión propia: si dos teléfonos los cambian,
 * hay que decidir cuál queda. El agua, los controles, las comidas y las sesiones se suman por su lado.
 */
export interface SyncedSettings {
  profile: Profile | null;
  reminders: ReminderSettings;
  voiceName: VoiceName;
  coachVoice: string | null;
  voiceAutoStart: boolean;
  preferences: Preferences;
  unit: WeightUnit;
}

export const SYNCED_KEYS: (keyof SyncedSettings)[] = ['profile', 'reminders', 'voiceName', 'coachVoice', 'voiceAutoStart', 'preferences', 'unit'];

/** Un valor como texto con las llaves ordenadas: la cuenta no devuelve las llaves en el orden en que se guardaron. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

export function sameValue(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Un valor de `mine` (el teléfono) frente a `theirs` (la cuenta) y `baseline` (lo último que se vio en la cuenta):
 * - si la cuenta no trae nada, queda el del teléfono;
 * - si el teléfono no lo tiene (un teléfono nuevo) o no lo cambió desde la base, se toma el de la cuenta, que es lo que
 *   cambió otro teléfono;
 * - si el teléfono lo cambió, queda el suyo y se sube a la cuenta. Sin base (un teléfono anterior a esto) pasa lo mismo;
 * - un objeto se junta campo por campo con la misma regla; una lista o un valor suelto, entero.
 */
function mergeValue(mine: unknown, theirs: unknown, baseline: unknown): unknown {
  if (theirs === undefined) return mine;
  if (mine === null || mine === undefined) return theirs;
  if (isRecord(mine) && isRecord(theirs) && (baseline === undefined || isRecord(baseline))) {
    const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
    return Object.fromEntries([...keys].map((key) => [key, mergeValue(mine[key], theirs[key], baseline?.[key])]));
  }
  return baseline !== undefined && sameValue(mine, baseline) ? theirs : mine;
}

/**
 * Junta lo del teléfono con lo de la cuenta, campo por campo, con `baseline` de lo último que se vio en la cuenta. Así,
 * dos teléfonos que cambian cosas distintas conservan los dos cambios, y uno que no tocó nada no pisa al otro.
 */
export function mergeSynced(local: SyncedSettings, remote: Partial<SyncedSettings>, base: Partial<SyncedSettings> | undefined): SyncedSettings {
  return Object.fromEntries(SYNCED_KEYS.map((key) => [key, mergeValue(local[key], remote[key], base?.[key])])) as unknown as SyncedSettings;
}

/** Lo que se sabe de la cuenta tras juntar: lo que trae de cada campo o, si no trae, lo que quedó. */
export function nextBase(remote: Partial<SyncedSettings>, merged: SyncedSettings): SyncedSettings {
  return Object.fromEntries(SYNCED_KEYS.map((key) => [key, remote[key] ?? merged[key]])) as unknown as SyncedSettings;
}
