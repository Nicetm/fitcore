import { lightenForPain } from './routine';
import type { PainReport, Session, SessionExercise, Zone } from './types';

/** Sesiones seguidas con la misma molestia para sugerir cuidar la zona siempre. */
const REPEATED_PAIN_SESSIONS = 3;

/** Agrega la molestia a las de hoy; si la zona ya estaba, queda la de mayor intensidad. */
export function mergePain(pains: PainReport[], report: PainReport): PainReport[] {
  const existing = pains.find(({ zone }) => zone === report.zone);
  if (!existing) return [...pains, report];
  if (existing.severity === 'strong') return pains;
  return pains.map((pain) => (pain.zone === report.zone ? report : pain));
}

function isStarted(item: SessionExercise): boolean {
  return item.sets.some((set) => set.done);
}

/** Ejercicio sin series hechas se quita; con series hechas se cierra con lo realizado. */
function closeOrRemove(item: SessionExercise): SessionExercise | undefined {
  return isStarted(item) ? { ...item, sets: item.sets.filter((set) => set.done) } : undefined;
}

export type Replacer = (item: SessionExercise, pains: PainReport[]) => SessionExercise | undefined;

/**
 * Aplica las molestias reportadas durante la sesión al ejercicio indicado (todas le afectan) y a los
 * siguientes no empezados que cargan alguna de esas zonas. Si alguna es fuerte se reemplaza o se cierra
 * el ejercicio; si todas son leves se baja la carga.
 */
export function applyPains(session: Session, exerciseIndex: number, reports: PainReport[], replace: Replacer): Session {
  const reported = reports.reduce(mergePain, [] as PainReport[]);
  const pains = reported.reduce(mergePain, session.pains);
  const relevantFor = (item: SessionExercise, index: number): PainReport[] => {
    if (index === exerciseIndex) return reported;
    if (index < exerciseIndex || isStarted(item)) return [];
    return reported.filter(({ zone }) => item.exercise.stresses.includes(zone));
  };

  const removed: { name: string; zone: Zone }[] = [];
  const updated = session.exercises.map((item, index) => {
    const relevant = relevantFor(item, index);
    if (relevant.length === 0) return item;
    const strong = relevant.find(({ severity }) => severity === 'strong');
    if (!strong) return item.mildPain ? item : lightenForPain(item, relevant[0].zone);
    if (isStarted(item)) return closeOrRemove(item);
    const replacement = replace(item, pains);
    const original = { name: item.exercise.name, zone: strong.zone };
    if (!replacement) {
      removed.push(original);
      return undefined;
    }
    return { ...replacement, replacedForPain: original };
  });

  const removedForPain = removed.length > 0 ? [...(session.removedForPain ?? []), ...removed] : session.removedForPain;
  return rebuild({ ...session, pains, removedForPain }, updated, exerciseIndex);
}

/** «Saltar hoy»: quita el ejercicio o lo cierra con las series ya hechas. */
export function skipExercise(session: Session, exerciseIndex: number): Session {
  const updated = session.exercises.map((item, index) => (index === exerciseIndex ? closeOrRemove(item) : item));
  const result = rebuild(session, updated, exerciseIndex);
  const skipped = session.exercises[exerciseIndex];
  if (result === session || isStarted(skipped)) return result;
  return { ...result, skippedSlots: [...(session.skippedSlots ?? []), skipped.slotId] };
}

/** Reemplaza un ejercicio no empezado (o lo quita si no hay alternativa). */
export function replaceExercise(session: Session, exerciseIndex: number, replacement: SessionExercise | undefined): Session {
  if (isStarted(session.exercises[exerciseIndex])) return session;
  const updated = session.exercises.map((item, index) => (index === exerciseIndex ? replacement : item));
  return rebuild(session, updated, exerciseIndex);
}

/** Recompone índices tras quitar ejercicios; nunca deja la sesión vacía. */
function rebuild(session: Session, updated: (SessionExercise | undefined)[], focusIndex: number): Session {
  if (updated.every((item) => item === undefined)) return session;

  const removedBefore = updated.slice(0, focusIndex).filter((item) => item === undefined).length;
  const exercises = updated.filter((item): item is SessionExercise => item !== undefined);
  const current = Math.min(focusIndex - removedBefore, exercises.length - 1);
  const focus = exercises[current];
  const focusDone = focus.sets.every((set) => set.done);

  return {
    ...session,
    exercises,
    currentExerciseIndex: current,
    completedExerciseIndex: focusDone ? current : undefined,
    setTimer: undefined,
    startedSet: undefined,
    ratingEndsAt: undefined,
  };
}

/** Zonas reportadas en cada una de las últimas sesiones y aún no marcadas como «a cuidar». */
export function repeatedPainZones(history: Session[], ignored: Zone[]): Zone[] {
  const recent = history.slice(-REPEATED_PAIN_SESSIONS);
  if (recent.length < REPEATED_PAIN_SESSIONS) return [];
  const [first, ...rest] = recent.map((session) => new Set(session.pains.map(({ zone }) => zone)));
  return [...first].filter((zone) => rest.every((zones) => zones.has(zone)) && !ignored.includes(zone));
}
