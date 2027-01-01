import { isSameDay } from '@fitcore/training/domain/history';
import { activeDuration } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import type { Place } from './types';

/**
 * Gasto en MET (múltiplos del gasto en reposo), según el Compendio de Actividades Físicas (Ainsworth et al.):
 * entrenamiento con pesas en el gimnasio y ejercicios en casa de esfuerzo moderado, y cardio a ritmo moderado.
 */
const METS: Record<Place, number> = { gimnasio: 5, casa: 3.8 };
const CARDIO_METS: Record<string, number> = { 'spin-bike': 6.8, treadmill: 5, elliptical: 5, 'easy-jog': 7 };
const MS_PER_HOUR = 3_600_000;

/** Tiempo de cardio hecho en la sesión, por ejercicio: lo que duraron sus series terminadas. */
function cardioSeconds(session: Session): { exerciseId: string; seconds: number }[] {
  return session.exercises
    .filter(({ exercise }) => CARDIO_METS[exercise.id] !== undefined)
    .map(({ exercise, sets }) => ({ exerciseId: exercise.id, seconds: sets.filter((set) => set.done).reduce((total, set) => total + set.value, 0) }));
}

/** El reposo vale 1 MET: el gasto del día ya lo cuenta, así que la sesión suma solo lo que pasa de ahí. */
const RESTING_MET = 1;

/**
 * Calorías que agrega una sesión sobre el reposo, que el gasto del día ya incluye: (MET − 1) × peso en kg × horas. El
 * cardio va con el MET de su máquina y el resto de la sesión como pesas.
 */
export function sessionKcal(session: Session, now: number, weightKg: number): number {
  const cardio = cardioSeconds(session);
  const cardioMs = cardio.reduce((total, { seconds }) => total + seconds * 1000, 0);
  const weightsMs = Math.max(0, activeDuration(session, now) - cardioMs);
  const cardioMetHours = cardio.reduce((total, { exerciseId, seconds }) => total + ((CARDIO_METS[exerciseId] - RESTING_MET) * seconds * 1000) / MS_PER_HOUR, 0);
  return Math.round(weightKg * ((METS[session.placeId] - RESTING_MET) * (weightsMs / MS_PER_HOUR) + cardioMetHours));
}

/**
 * Calorías de las sesiones del día de `now` (hoy, o un día anterior con cualquier hora de ese día). La sesión en curso
 * también suma: si no, entrenando se verían 0 hasta terminar.
 */
export function trainingKcalOn(history: Session[], activeSession: Session | undefined, now: number, weightKg: number): number {
  return [...history, ...(activeSession && !activeSession.finishedAt ? [activeSession] : [])]
    .filter((session) => isSameDay(new Date(now), session.startedAt))
    .reduce((total, session) => total + sessionKcal(session, now, weightKg), 0);
}
