import type { Profile } from './types';

/** Campos que se agregaron al perfil después: pueden faltar en lo guardado por versiones anteriores. */
type AddedFields = 'training' | 'experience' | 'cardioMachine' | 'cardioOrder';

export type StoredProfile = Omit<Profile, AddedFields> & Partial<Pick<Profile, AddedFields>>;

/**
 * Los perfiles anteriores entrenaban solo pesas, con el peso de principiante y las series del objetivo (lo mismo que
 * «retomando»): se completan así, sin cambiar su plan.
 */
export function migrateProfile(stored: StoredProfile): Profile {
  return {
    ...stored,
    training: stored.training ?? 'pesas',
    experience: stored.experience ?? 'retomando',
    cardioMachine: stored.cardioMachine ?? 'bici',
    cardioOrder: stored.cardioOrder ?? 'antes',
  };
}
