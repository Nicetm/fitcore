import { ALL_EQUIPMENT } from './exercises';
import type { Equipment, Place, PlaceKind, Profile, SessionMinutes } from './types';

export const SESSION_MINUTES: SessionMinutes[] = [30, 60, 90, 120];
export const DEFAULT_MINUTES: SessionMinutes = 60;

export type PlaceChoice = 'gym' | 'home' | 'both';

const PLACE_NAMES: Record<PlaceKind, string> = { gym: 'Gimnasio', home: 'Casa', outdoor: 'Al aire libre' };

export function createPlace(kind: PlaceKind, equipment: Equipment[] = kind === 'gym' ? ALL_EQUIPMENT : []): Place {
  return { id: `${kind}-${Date.now().toString(36)}`, name: PLACE_NAMES[kind], kind, equipment };
}

export function placesFor(choice: PlaceChoice, homeEquipment: Equipment[]): Place[] {
  const gym: Place = { id: 'gym', name: PLACE_NAMES.gym, kind: 'gym', equipment: ALL_EQUIPMENT };
  const home: Place = { id: 'home', name: PLACE_NAMES.home, kind: 'home', equipment: homeEquipment };
  if (choice === 'gym') return [gym];
  if (choice === 'home') return [home];
  return [gym, home];
}

/** Valores usados cuando el usuario salta una pregunta del primer ingreso. */
export function defaultProfile(): Profile {
  const places = placesFor('gym', []);
  return {
    version: 2,
    goal: 'muscle',
    experience: 'under-year',
    daysPerWeek: 3,
    minutes: DEFAULT_MINUTES,
    places,
    activePlaceId: places[0].id,
    careZones: [],
    excluded: [],
    swaps: {},
    dismissedPainAlerts: [],
    askDayCheck: true,
  };
}
