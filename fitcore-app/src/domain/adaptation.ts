import { CATALOG, exercisesForPattern, getExercise } from './exercises';
import type { Equipment, Exercise, Pattern, Place, Profile, Zone } from './types';

const MAX_ALTERNATIVES = 5;

/** Por qué la rutina no usa el ejercicio preferido de un hueco. */
export type ReplaceReason = 'equipment' | 'experience' | 'care-zone' | 'pain' | 'excluded' | 'choice';

/** Restricciones vigentes: equipo del lugar, experiencia, zonas a cuidar y molestias fuertes de hoy. */
export interface Constraints {
  equipment: Set<Equipment>;
  allowAdvanced: boolean;
  careZones: Zone[];
  painZones: Zone[];
  excluded: Set<string>;
}

export function activePlace(profile: Profile): Place {
  return profile.places.find((place) => place.id === profile.activePlaceId) ?? profile.places[0];
}

export function constraintsFor(profile: Profile, painZones: Zone[] = [], placeId = profile.activePlaceId): Constraints {
  const place = profile.places.find((candidate) => candidate.id === placeId) ?? activePlace(profile);
  return {
    equipment: new Set(place.equipment),
    allowAdvanced: profile.experience !== 'none',
    careZones: profile.careZones,
    painZones,
    excluded: new Set(profile.excluded),
  };
}

/** Primer motivo que impide usar el ejercicio, o `undefined` si está permitido. */
export function blockReason(exercise: Exercise, constraints: Constraints): ReplaceReason | undefined {
  if (constraints.excluded.has(exercise.id)) return 'excluded';
  if (!exercise.requires.every((item) => constraints.equipment.has(item))) return 'equipment';
  if (exercise.advanced && !constraints.allowAdvanced) return 'experience';
  if (exercise.stresses.some((zone) => constraints.careZones.includes(zone))) return 'care-zone';
  if (exercise.stresses.some((zone) => constraints.painZones.includes(zone))) return 'pain';
  return undefined;
}

export function isAllowed(exercise: Exercise, constraints: Constraints): boolean {
  return blockReason(exercise, constraints) === undefined;
}

/** Alternativas permitidas: primero el mismo patrón de movimiento, luego el mismo músculo. */
export function findAlternatives(exercise: Exercise, constraints: Constraints, usedIds: Set<string>): Exercise[] {
  const candidates = CATALOG.filter(
    (candidate) => candidate.id !== exercise.id && !usedIds.has(candidate.id) && isAllowed(candidate, constraints),
  );
  const samePattern = candidates.filter((candidate) => candidate.pattern === exercise.pattern);
  const sameMuscle = candidates.filter((candidate) => candidate.pattern !== exercise.pattern && candidate.muscle === exercise.muscle);
  return [...samePattern, ...sameMuscle].slice(0, MAX_ALTERNATIVES);
}

export interface Slot {
  id: string;
  pattern: Pattern;
}

export interface ResolvedExercise {
  slotId: string;
  exercise: Exercise;
  /** Ejercicio preferido del hueco cuando no se pudo usar, con el motivo. */
  instead?: { exercise: Exercise; reason: ReplaceReason };
}

export interface Resolution {
  exercises: ResolvedExercise[];
  /** Huecos sin ningún ejercicio posible con las restricciones vigentes. */
  omitted: { slotId: string; exercise: Exercise; reason: ReplaceReason }[];
}

/**
 * Elige un ejercicio por hueco: el cambio «Siempre» del usuario si sigue siendo posible
 * y, si no, el primero permitido del patrón sin repetir ejercicios en la sesión.
 */
export function resolveSlots(slots: Slot[], profile: Profile, constraints: Constraints): Resolution {
  const used = new Set<string>();
  const resolution: Resolution = { exercises: [], omitted: [] };

  for (const slot of slots) {
    const candidates = exercisesForPattern(slot.pattern).filter((candidate) => !used.has(candidate.id));
    const preferred = candidates[0];
    if (!preferred) continue;
    const chosen = getExercise(profile.swaps[slot.id] ?? '');
    const pick =
      chosen && !used.has(chosen.id) && isAllowed(chosen, constraints)
        ? chosen
        : candidates.find((candidate) => isAllowed(candidate, constraints));

    if (!pick) {
      resolution.omitted.push({ slotId: slot.id, exercise: preferred, reason: blockReason(preferred, constraints) ?? 'equipment' });
      continue;
    }

    used.add(pick.id);
    const reason = pick.id === preferred.id ? undefined : (blockReason(preferred, constraints) ?? 'choice');
    resolution.exercises.push({
      slotId: slot.id,
      exercise: pick,
      instead: reason ? { exercise: preferred, reason } : undefined,
    });
  }

  return resolution;
}
