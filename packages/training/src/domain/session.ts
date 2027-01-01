import { isSameDay } from './history';
import { clampWeight, DEFAULT_FEEDBACK } from './progression';
import type { Exercise, Feedback, Session, SessionExercise, WorkSet } from './types';

export const MIN_SET_VALUE = 1;
export const PREPARE_SECONDS = 10;
/** Tiempo para cambiar la valoración propuesta antes de pasar solo al siguiente ejercicio. */
export const RATING_SECONDS = 30;
/** Cómo se muestra y se ajusta el valor de una serie (que siempre se guarda en repeticiones o segundos). */
export interface ValueUnit {
  /** Rótulo del campo: «Reps», «Segundos», «Minutos». */
  label: string;
  /** Unidad junto al número: «reps», «s», «min». */
  short: string;
  /** Repeticiones o segundos que vale cada unidad mostrada. */
  factor: number;
  /** Incremento de los botones +/−, en repeticiones o segundos. */
  step: number;
}

const REPS_UNIT: ValueUnit = { label: 'Reps', short: 'reps', factor: 1, step: 1 };
const SECONDS_UNIT: ValueUnit = { label: 'Segundos', short: 's', factor: 1, step: 5 };
/** El cardio dura minutos: se muestra y se ajusta de a un minuto. */
const MINUTES_UNIT: ValueUnit = { label: 'Minutos', short: 'min', factor: 60, step: 60 };

export function valueUnit(exercise: Exercise): ValueUnit {
  if (exercise.measurement !== 'time') return REPS_UNIT;
  return exercise.pattern === 'cardio' ? MINUTES_UNIT : SECONDS_UNIT;
}

export type SessionAction =
  | { type: 'update-set'; exerciseIndex: number; setIndex: number; weightKg?: number; value?: number }
  | { type: 'toggle-set'; exerciseIndex: number; setIndex: number; now: number }
  | { type: 'start-set'; exerciseIndex: number; setIndex: number; now: number }
  | { type: 'start-set-timer'; exerciseIndex: number; setIndex: number; now: number }
  | { type: 'select-exercise'; exerciseIndex: number }
  /** Con `advance`, la valoración cierra el ejercicio (como la que se responde por voz): se pasa al siguiente. */
  | { type: 'rate-exercise'; exerciseIndex: number; feedback: Feedback; advance?: boolean }
  /** La cuenta de valoración vuelve a partir (cuando el coach termina de preguntar cómo le fue). */
  | { type: 'restart-rating'; now: number }
  /** Con «No llegué»: lo que realmente hizo en una serie ya marcada (repeticiones o segundos). */
  | { type: 'correct-set'; exerciseIndex: number; setIndex: number; value: number }
  | { type: 'advance' }
  | { type: 'adjust-rest'; seconds: number; now: number }
  | { type: 'end-rest'; now: number }
  | { type: 'complete-all'; exerciseIndex: number; now: number }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  | { type: 'finish'; now: number }
  /** Vuelve a la sesión desde el resumen, si se terminó por error; el rato en el resumen cuenta como pausa. */
  | { type: 'reopen'; now: number }
  /** Desmarca las series de un ejercicio para hacerlo de nuevo. */
  | { type: 'restart-exercise'; exerciseIndex: number }
  /** Deja la sesión como recién empezada: sin series hechas y con el tiempo desde cero. */
  | { type: 'restart-session'; now: number };

/** Duración de la sesión sin contar las pausas. */
export function activeDuration(session: Session, now: number): number {
  const end = session.finishedAt ?? session.pausedAt ?? now;
  return Math.max(0, end - session.startedAt - (session.pausedMs ?? 0));
}

/** Lo que lleva la serie empezada con ▶, sin contar la pausa en curso. */
export function startedSetElapsed(session: Session, now: number): number {
  if (!session.startedSet) return 0;
  return Math.max(0, (session.pausedAt ?? now) - session.startedSet.startedAt);
}

export function isExerciseComplete(item: SessionExercise): boolean {
  return item.sets.every((set) => set.done);
}

/** Las series se hacen en orden: solo la primera pendiente puede iniciarse o marcarse. */
export function nextPendingSetIndex(item: SessionExercise): number {
  return item.sets.findIndex((set) => !set.done);
}

/** Solo la última serie hecha puede desmarcarse, para mantener el orden. */
export function lastDoneSetIndex(item: SessionExercise): number {
  const pending = nextPendingSetIndex(item);
  return (pending === -1 ? item.sets.length : pending) - 1;
}

function canToggleSet(item: SessionExercise, setIndex: number): boolean {
  return setIndex === nextPendingSetIndex(item) || setIndex === lastDoneSetIndex(item);
}

export function countSets(session: Session): { done: number; total: number } {
  const sets = session.exercises.flatMap((item) => item.sets);
  return { done: sets.filter((set) => set.done).length, total: sets.length };
}

/**
 * Una sesión sin terminar de un día anterior en la que no se hizo ninguna serie: no tiene nada que conservar y, si se
 * dejara, el inicio la mostraría «en curso» aunque hoy sea de descanso.
 */
export function isStaleUnstarted(session: Session, now: number): boolean {
  return session.finishedAt === undefined && !isSameDay(new Date(now), session.startedAt) && countSets(session).done === 0;
}

export function sessionVolumeKg(session: Session): number {
  return session.exercises
    .filter((item) => item.exercise.measurement === 'load')
    .flatMap((item) => item.sets)
    .filter((set) => set.done)
    .reduce((total, set) => total + set.weightKg * set.value, 0);
}

/** Siguiente ejercicio sin completar después de `fromIndex`, recorriendo la sesión de forma circular. */
export function findNextExerciseIndex(session: Session, fromIndex: number): number | undefined {
  const count = session.exercises.length;
  for (let offset = 1; offset < count; offset += 1) {
    const index = (fromIndex + offset) % count;
    if (!isExerciseComplete(session.exercises[index])) return index;
  }
  return undefined;
}

/** En pausa solo se puede reanudar, terminar, reiniciar, ajustar valores o mirar otro ejercicio. */
const ALLOWED_WHILE_PAUSED: SessionAction['type'][] = [
  'resume',
  'finish',
  'update-set',
  'select-exercise',
  'rate-exercise',
  'correct-set',
  'restart-exercise',
  'restart-session',
];

export function sessionReducer(session: Session, action: SessionAction): Session {
  if (session.pausedAt !== undefined && !ALLOWED_WHILE_PAUSED.includes(action.type)) return session;
  switch (action.type) {
    case 'update-set':
      return updateSets(session, action.exerciseIndex, action.setIndex, (item, set) => ({
        ...set,
        weightKg: action.weightKg === undefined ? set.weightKg : clampWeight(item.exercise, action.weightKg),
        value: action.value === undefined ? set.value : Math.max(MIN_SET_VALUE, Math.round(action.value)),
      }));
    case 'toggle-set':
      if (!canToggleSet(session.exercises[action.exerciseIndex], action.setIndex)) return session;
      return toggleSet(recordDuration(session, action.exerciseIndex, action.setIndex, action.now), action.exerciseIndex, action.setIndex, action.now);
    case 'complete-all':
      return completeAll(session, action.exerciseIndex, action.now);
    case 'pause':
      // Una sesión terminada (en su resumen) ya no corre: no hay nada que pausar.
      return session.finishedAt === undefined ? { ...session, pausedAt: action.now } : session;
    case 'resume':
      return resume(session, action.now);
    case 'start-set':
      return startSet(session, action.exerciseIndex, action.setIndex, action.now);
    case 'start-set-timer':
      return startSetTimer(session, action.exerciseIndex, action.setIndex, action.now);
    case 'select-exercise':
      return selectExercise(session, action.exerciseIndex);
    case 'rate-exercise': {
      const rated = updateExercise(session, action.exerciseIndex, (item) => ({ ...item, feedback: action.feedback }));
      // «No llegué» pide corregir las series: la cuenta se detiene y se avanza con «Siguiente».
      if (action.feedback === 'missed') return { ...rated, ratingEndsAt: undefined };
      return action.advance ? advance(rated) : rated;
    }
    case 'restart-rating':
      return session.ratingEndsAt === undefined ? session : { ...session, ratingEndsAt: action.now + RATING_SECONDS * 1000 };
    case 'correct-set':
      return correctSet(session, action.exerciseIndex, action.setIndex, action.value);
    case 'advance':
      return advance(session);
    case 'adjust-rest':
      return adjustRest(session, action.seconds, action.now);
    case 'end-rest':
      return startNextSet(advance({ ...session, rest: undefined }), action.now);
    case 'finish': {
      const active = resume(session, action.now);
      return { ...active, rest: undefined, setTimer: undefined, startedSet: undefined, ratingEndsAt: undefined, finishedAt: action.now };
    }
    case 'reopen':
      if (session.finishedAt === undefined) return session;
      return { ...session, finishedAt: undefined, pausedMs: (session.pausedMs ?? 0) + Math.max(0, action.now - session.finishedAt) };
    case 'restart-exercise':
      return restartExercise(session, action.exerciseIndex);
    case 'restart-session':
      return restartSession(session, action.now);
  }
}

/** Lo que corre en la sesión (descanso, cronómetros y valoración) se corta al reiniciar. */
const STOPPED_CLOCKS = { rest: undefined, setTimer: undefined, startedSet: undefined, completedExerciseIndex: undefined, ratingEndsAt: undefined };

function clearSets(item: SessionExercise): SessionExercise {
  return { ...item, feedback: undefined, sets: item.sets.map((set) => ({ ...set, done: false, durationMs: undefined })) };
}

function restartExercise(session: Session, exerciseIndex: number): Session {
  return { ...updateExercise(session, exerciseIndex, clearSets), ...STOPPED_CLOCKS, currentExerciseIndex: exerciseIndex };
}

/** Conserva los ajustes de hoy (molestias, energía, ejercicios saltados y cargas editadas). */
function restartSession(session: Session, now: number): Session {
  return {
    ...session,
    ...STOPPED_CLOCKS,
    exercises: session.exercises.map(clearSets),
    startedAt: now,
    pausedAt: undefined,
    pausedMs: undefined,
    currentExerciseIndex: 0,
  };
}

function updateExercise(session: Session, exerciseIndex: number, update: (item: SessionExercise) => SessionExercise): Session {
  return {
    ...session,
    exercises: session.exercises.map((item, index) => (index === exerciseIndex ? update(item) : item)),
  };
}

/** Solo se edita la serie en curso; el ajuste se copia a las pendientes siguientes. */
function updateSets(
  session: Session,
  exerciseIndex: number,
  setIndex: number,
  update: (item: SessionExercise, set: WorkSet) => WorkSet,
): Session {
  const item = session.exercises[exerciseIndex];
  if (setIndex !== nextPendingSetIndex(item)) return session;
  return updateExercise(session, exerciseIndex, (current) => ({
    ...current,
    sets: current.sets.map((set, index) => (index >= setIndex ? update(current, set) : set)),
  }));
}

/**
 * Terminar una serie inicia el descanso, salvo la última del ejercicio: ahí se propone «Justo»
 * y, si queda otro ejercicio, se pasa a él al pedirlo o al vencer la cuenta de valoración.
 */
function toggleSet(session: Session, exerciseIndex: number, setIndex: number, now: number): Session {
  const toggled = updateExercise(session, exerciseIndex, (item) => ({
    ...item,
    sets: item.sets.map((set, index) => (index === setIndex ? { ...set, done: !set.done } : set)),
  }));

  const item = toggled.exercises[exerciseIndex];
  if (!item.sets[setIndex].done) {
    return { ...toggled, rest: undefined, completedExerciseIndex: undefined, ratingEndsAt: undefined };
  }

  if (!isExerciseComplete(item)) {
    return { ...toggled, rest: { startedAt: now, endsAt: now + item.exercise.restSeconds * 1000 }, completedExerciseIndex: undefined };
  }

  const hasNext = findNextExerciseIndex(toggled, exerciseIndex) !== undefined;
  return {
    ...updateExercise(toggled, exerciseIndex, (current) => ({ ...current, feedback: current.feedback ?? DEFAULT_FEEDBACK })),
    rest: undefined,
    completedExerciseIndex: exerciseIndex,
    ratingEndsAt: hasNext ? now + RATING_SECONDS * 1000 : undefined,
  };
}

/**
 * Corrige lo hecho en una serie ya marcada de un ejercicio con «No llegué»: entre 1 y lo programado,
 * porque no llegó. Es lo que se guarda, lo que ve el trainer y de donde parte la próxima sesión.
 */
function correctSet(session: Session, exerciseIndex: number, setIndex: number, value: number): Session {
  const item = session.exercises[exerciseIndex];
  const set = item?.sets[setIndex];
  if (!set?.done || item.feedback !== 'missed') return session;
  const top = item.planned?.value ?? set.value;
  const corrected = Math.min(top, Math.max(MIN_SET_VALUE, Math.round(value)));
  return updateExercise(session, exerciseIndex, (current) => ({
    ...current,
    sets: current.sets.map((candidate, index) => (index === setIndex ? { ...candidate, value: corrected } : candidate)),
  }));
}

/** Volver a un ejercicio terminado reabre su valoración para corregirla, sin cuenta regresiva. */
function selectExercise(session: Session, exerciseIndex: number): Session {
  const complete = isExerciseComplete(session.exercises[exerciseIndex]);
  return {
    ...session,
    currentExerciseIndex: exerciseIndex,
    completedExerciseIndex: complete ? exerciseIndex : undefined,
    ratingEndsAt: undefined,
  };
}

/** Pasa al siguiente ejercicio pendiente si el actual quedó completo. */
function advance(session: Session): Session {
  if (session.completedExerciseIndex === undefined) return session;
  return {
    ...session,
    completedExerciseIndex: undefined,
    ratingEndsAt: undefined,
    currentExerciseIndex: findNextExerciseIndex(session, session.completedExerciseIndex) ?? session.currentExerciseIndex,
  };
}

/**
 * Al terminar el descanso la serie siguiente parte sola (las de tiempo con su preparación).
 * La primera serie de cada ejercicio se empieza a mano; para cortar está la pausa.
 */
function startNextSet(session: Session, now: number): Session {
  const exerciseIndex = session.currentExerciseIndex;
  const item = session.exercises[exerciseIndex];
  const setIndex = nextPendingSetIndex(item);
  if (setIndex === -1) return session;
  return item.exercise.measurement === 'time' ? startSetTimer(session, exerciseIndex, setIndex, now) : startSet(session, exerciseIndex, setIndex, now);
}

/** Siguiente ejercicio que se mostrará al avanzar, si queda alguno. */
export function upcomingExercise(session: Session): SessionExercise | undefined {
  if (session.completedExerciseIndex === undefined) return undefined;
  const index = findNextExerciseIndex(session, session.completedExerciseIndex);
  return index === undefined ? undefined : session.exercises[index];
}

/** Al terminar la serie empezada con ▶ se guarda lo que tomó; luego se limpian los cronómetros. */
function recordDuration(session: Session, exerciseIndex: number, setIndex: number, now: number): Session {
  const started = session.startedSet;
  const cleared = { ...session, setTimer: undefined, startedSet: undefined };
  if (!started || started.exerciseIndex !== exerciseIndex || started.setIndex !== setIndex) return cleared;
  const durationMs = Math.max(0, now - started.startedAt);
  return updateExercise(cleared, exerciseIndex, (item) => ({
    ...item,
    sets: item.sets.map((set, index) => (index === setIndex ? { ...set, durationMs } : set)),
  }));
}

/**
 * «Completar todas»: marca de una vez las series pendientes con lo indicado. Cierra como la última
 * serie (sin descanso y con la valoración del ejercicio).
 */
function completeAll(session: Session, exerciseIndex: number, now: number): Session {
  const item = session.exercises[exerciseIndex];
  const pending = item.sets.flatMap((set, index) => (set.done ? [] : [index]));
  if (pending.length === 0) return session;
  const last = pending[pending.length - 1];
  const marked = updateExercise({ ...session, rest: undefined, setTimer: undefined, startedSet: undefined }, exerciseIndex, (current) => ({
    ...current,
    sets: current.sets.map((set, index) => (index !== last && !set.done ? { ...set, done: true } : set)),
  }));
  return toggleSet(marked, exerciseIndex, last, now);
}

/** Al reanudar, los cronómetros corren desde donde quedaron: todo se corre en lo que duró la pausa. */
function resume(session: Session, now: number): Session {
  if (session.pausedAt === undefined) return session;
  const paused = now - session.pausedAt;
  const shift = (time: number) => time + paused;
  return {
    ...session,
    pausedAt: undefined,
    pausedMs: (session.pausedMs ?? 0) + paused,
    rest: session.rest && { startedAt: shift(session.rest.startedAt), endsAt: shift(session.rest.endsAt) },
    startedSet: session.startedSet && { ...session.startedSet, startedAt: shift(session.startedSet.startedAt) },
    setTimer: session.setTimer && { ...session.setTimer, workStartsAt: shift(session.setTimer.workStartsAt), endsAt: shift(session.setTimer.endsAt) },
    ratingEndsAt: session.ratingEndsAt === undefined ? undefined : shift(session.ratingEndsAt),
  };
}

/** ▶ en una serie de repeticiones: empezar corta el descanso pendiente; el nuevo parte al terminarla. */
function startSet(session: Session, exerciseIndex: number, setIndex: number, now: number): Session {
  if (setIndex !== nextPendingSetIndex(session.exercises[exerciseIndex])) return session;
  return { ...session, rest: undefined, setTimer: undefined, startedSet: { exerciseIndex, setIndex, startedAt: now } };
}

/**
 * Serie por tiempo: cuenta regresiva de preparación y luego el tiempo de trabajo.
 * Tocar durante la preparación empieza el trabajo de inmediato.
 */
function startSetTimer(session: Session, exerciseIndex: number, setIndex: number, now: number): Session {
  const item = session.exercises[exerciseIndex];
  if (setIndex !== nextPendingSetIndex(item)) return session;

  const workMs = item.sets[setIndex].value * 1000;
  const current = session.setTimer;
  const preparing = current?.exerciseIndex === exerciseIndex && current.setIndex === setIndex && now < current.workStartsAt;
  const workStartsAt = preparing ? now : now + PREPARE_SECONDS * 1000;

  return {
    ...session,
    rest: undefined,
    startedSet: undefined,
    setTimer: { exerciseIndex, setIndex, workStartsAt, endsAt: workStartsAt + workMs },
  };
}

function adjustRest(session: Session, seconds: number, now: number): Session {
  if (!session.rest) return session;
  const endsAt = session.rest.endsAt + seconds * 1000;
  return endsAt > now ? { ...session, rest: { ...session.rest, endsAt } } : startNextSet({ ...session, rest: undefined }, now);
}
