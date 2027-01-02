import type { Preferences } from '@fitcore/training/domain/types';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDERS } from './reminders';
import { mergeSynced, nextBase, sameValue, type SyncedSettings } from './syncMerge';
import type { Profile } from './types';

const preferences: Preferences = { version: 3, place: 'gimnasio', dismissedPainAlerts: [], askDayCheck: true };
const profile = { name: 'Pablo', weightKg: 80 } as unknown as Profile;

const settings: SyncedSettings = {
  profile,
  reminders: DEFAULT_REMINDERS,
  voiceName: 'mason',
  coachVoice: null,
  voiceAutoStart: false,
  preferences,
  unit: 'kg',
};

describe('mergeSynced', () => {
  it('un teléfono que no cambió nada toma lo que cambió el otro', () => {
    const remote = { profile: { ...profile, weightKg: 78 } as Profile, unit: 'lb' as const };
    const merged = mergeSynced(settings, remote, settings);
    expect(merged.profile).toEqual(remote.profile);
    expect(merged.unit).toBe('lb');
  });

  it('un teléfono que cambió algo no lo pierde, aunque la cuenta traiga otra cosa', () => {
    const local = { ...settings, voiceAutoStart: true };
    const remote = { voiceAutoStart: false, unit: 'lb' as const };
    const merged = mergeSynced(local, remote, settings);
    expect(merged.voiceAutoStart).toBe(true);
    expect(merged.unit).toBe('lb');
  });

  it('dos teléfonos que cambian campos distintos conservan los dos cambios', () => {
    const local = { ...settings, reminders: { ...DEFAULT_REMINDERS, trainingTime: '19:30' } };
    const remote = { profile: { ...profile, weightKg: 77 } as Profile };
    const merged = mergeSynced(local, remote, settings);
    expect(merged.reminders.trainingTime).toBe('19:30');
    expect(merged.profile?.weightKg).toBe(77);
  });

  it('dentro del perfil también junta campo por campo', () => {
    const base = { ...settings, profile: { name: 'Pablo', weightKg: 80, goal: 'salud' } as unknown as Profile };
    const local = { ...base, profile: { ...base.profile, goal: 'ganar_musculo' } as unknown as Profile };
    const remote = { profile: { ...base.profile, weightKg: 78 } as Profile };
    expect(mergeSynced(local, remote, base).profile).toEqual({ name: 'Pablo', weightKg: 78, goal: 'ganar_musculo' });
  });

  it('un teléfono sin perfil toma el de la cuenta', () => {
    expect(mergeSynced({ ...settings, profile: null }, { profile }, undefined).profile).toEqual(profile);
  });

  it('sin base, queda lo del teléfono', () => {
    const merged = mergeSynced(settings, { unit: 'lb' }, undefined);
    expect(merged.unit).toBe('kg');
  });

  it('si la cuenta no trae un campo, queda el del teléfono', () => {
    expect(mergeSynced(settings, {}, settings)).toEqual(settings);
  });
});

describe('sameValue', () => {
  it('no depende del orden de las llaves', () => {
    expect(sameValue({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 2 })).toBe(false);
  });
});

describe('nextBase', () => {
  it('toma de la cuenta lo que trae y del resultado lo que no', () => {
    const base = nextBase({ unit: 'lb' }, settings);
    expect(base.unit).toBe('lb');
    expect(base.voiceName).toBe('mason');
  });
});
