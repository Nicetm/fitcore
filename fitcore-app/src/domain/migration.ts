import { ALL_EQUIPMENT, getExercise } from './exercises';
import { DEFAULT_MINUTES, SESSION_MINUTES } from './profile';
import type { Equipment, Exercise, Feedback, PainReport, Place, Profile, Session, SessionExercise, Zone } from './types';

/** Perfil de versiones anteriores (paquetes de equipo y 3 zonas de molestia). */
interface LegacyProfile {
  level?: 'beginner' | 'intermediate';
  environment?: string;
  daysPerWeek?: number;
  injuries?: Zone[];
}

const LEGACY_PLACES: Record<string, Omit<Place, 'id'>> = {
  'full-gym': { name: 'Gimnasio', kind: 'gym', equipment: ALL_EQUIPMENT },
  'multi-gym': { name: 'Gimnasio', kind: 'gym', equipment: ['machine', 'cable'] },
  machines: { name: 'Gimnasio', kind: 'gym', equipment: ['machine', 'cable'] },
  rack: { name: 'Casa', kind: 'home', equipment: ['barbell', 'rack', 'bench'] },
  dumbbells: { name: 'Casa', kind: 'home', equipment: ['dumbbell', 'bench'] },
  bodyweight: { name: 'Casa', kind: 'home', equipment: [] as Equipment[] },
};

export function migrateProfile(stored: Profile | LegacyProfile | undefined): Profile | undefined {
  if (!stored) return undefined;
  if ('version' in stored && stored.version === 2) {
    return SESSION_MINUTES.includes(stored.minutes) ? stored : { ...stored, minutes: DEFAULT_MINUTES };
  }

  const legacy = stored as LegacyProfile;
  const place: Place = { id: 'place-1', ...(LEGACY_PLACES[legacy.environment ?? ''] ?? LEGACY_PLACES['full-gym']) };
  return {
    version: 2,
    goal: 'muscle',
    experience: legacy.level === 'intermediate' ? 'over-year' : 'under-year',
    daysPerWeek: legacy.daysPerWeek ?? 3,
    minutes: DEFAULT_MINUTES,
    places: [place],
    activePlaceId: place.id,
    careZones: legacy.injuries ?? [],
    excluded: [],
    swaps: {},
    dismissedPainAlerts: [],
    askDayCheck: true,
  };
}

type StoredSessionExercise = Omit<SessionExercise, 'slotId' | 'exercise' | 'feedback'> & {
  slotId?: string;
  exercise: Partial<Exercise> & { id: string };
  feedback?: Feedback | LegacyFeedback;
};

/** Valoraciones de 3 niveles de versiones anteriores, llevadas a la escala de esfuerzo actual. */
type LegacyFeedback = 'done' | 'hard';
const LEGACY_FEEDBACK: Record<LegacyFeedback, Feedback> = { done: 'moderate', hard: 'failure' };

function migrateFeedback(feedback: Feedback | LegacyFeedback | undefined): Feedback | undefined {
  return feedback === 'done' || feedback === 'hard' ? LEGACY_FEEDBACK[feedback] : feedback;
}

type StoredSession = Omit<Session, 'exercises' | 'pains' | 'placeId'> & {
  exercises: StoredSessionExercise[];
  pains?: PainReport[];
  placeId?: string;
  todayInjury?: Zone;
};

/**
 * La descripción (nombre, músculos y zonas) siempre se toma del catálogo actual; la prescripción
 * guardada (descansos y rangos ajustados al perfil) se conserva.
 */
function currentExercise(stored: Partial<Exercise> & { id: string }): Exercise | undefined {
  const catalog = getExercise(stored.id);
  if (!catalog) return stored.requires && stored.works ? (stored as Exercise) : undefined;
  if (!stored.requires) return catalog;
  const { name, muscle, works, stresses } = catalog;
  return { ...catalog, ...stored, name, muscle, works, stresses };
}

/**
 * Normaliza sesiones guardadas por versiones anteriores sin perder el historial:
 * los ejercicios antiguos toman la ficha actual del catálogo.
 */
export function migrateSession(stored: StoredSession): Session {
  const { todayInjury, ...rest } = stored;
  const exercises = stored.exercises.flatMap((item): SessionExercise[] => {
    const current = currentExercise(item.exercise);
    return current
      ? [{ ...item, slotId: item.slotId ?? item.exercise.id, exercise: current, feedback: migrateFeedback(item.feedback) }]
      : [];
  });
  return {
    ...rest,
    exercises,
    placeId: stored.placeId ?? 'place-1',
    pains: stored.pains ?? (todayInjury ? [{ zone: todayInjury, severity: 'strong' }] : []),
    currentExerciseIndex: Math.min(stored.currentExerciseIndex, Math.max(0, exercises.length - 1)),
  };
}

export type { StoredSession };
