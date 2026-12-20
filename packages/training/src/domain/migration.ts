import { getExercise } from '@fitcore/shared/catalog';
import type { Exercise, Feedback, PainReport, PlanPlace, Preferences, Session, SessionExercise, Zone } from './types';

/** Perfiles de versiones anteriores (antes de que el trainer definiera el plan): solo se conservan las preferencias. */
interface LegacyProfile {
  version?: number;
  dismissedPainAlerts?: Zone[];
  askDayCheck?: boolean;
}

export function migratePreferences(stored: Preferences | LegacyProfile | undefined): Preferences | undefined {
  if (!stored) return undefined;
  if (stored.version === 3) return stored as Preferences;
  return {
    version: 3,
    place: 'gimnasio',
    dismissedPainAlerts: stored.dismissedPainAlerts ?? [],
    askDayCheck: stored.askDayCheck ?? true,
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

/** Lugares de versiones anteriores («home», «home-…», «gym», «place-1»). */
function migratePlace(placeId: string | undefined): PlanPlace {
  if (placeId === 'casa' || placeId?.startsWith('home')) return 'casa';
  return 'gimnasio';
}

/**
 * La descripción (nombre, músculos y zonas) siempre se toma del catálogo actual; la prescripción
 * guardada (descansos y rangos) se conserva.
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
    placeId: migratePlace(stored.placeId),
    pains: stored.pains ?? (todayInjury ? [{ zone: todayInjury, severity: 'strong' }] : []),
    currentExerciseIndex: Math.min(stored.currentExerciseIndex, Math.max(0, exercises.length - 1)),
  };
}

export type { StoredSession };
