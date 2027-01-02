import { constraintsFor, findAlternatives } from './adaptation';
import { findLastPerformance } from './history';
import { clampWeight, nextPrescription, type Prescription } from './progression';
import type {
  DayCheck,
  Exercise,
  PainReport,
  PlanPlace,
  PlanRoutine,
  PrescriptionBasis,
  Session,
  SessionExercise,
  TrainingPlan,
  TrainingSetup,
  Zone,
} from './types';

/** Tiempo estimado de ejecución por serie, usado para calcular la duración de la rutina. */
const WORK_SECONDS_PER_SET = 45;
/** Calentamiento antes del primer ejercicio y tiempo para pasar de un ejercicio al siguiente. */
const WARMUP_SECONDS = 5 * 60;
const TRANSITION_SECONDS = 60;
const DURATION_ROUNDING_MINUTES = 5;
const MIN_SETS = 2;
const LOW_ENERGY_LOAD_FACTOR = 0.9;
const MILD_PAIN_LOAD_FACTOR = 0.8;
const SECONDS_ROUNDING = 5;

export function planFor(setup: TrainingSetup, place: PlanPlace): TrainingPlan | undefined {
  return setup.plans.find((plan) => plan.place === place);
}

export function findRoutine(setup: TrainingSetup, place: PlanPlace, workoutId: string): PlanRoutine | undefined {
  return planFor(setup, place)?.routines.find((routine) => String(routine.id) === workoutId);
}

/** Siguiente rutina del plan, en el orden que definió el trainer, según la última sesión en ese lugar. */
export function nextRoutine(plan: TrainingPlan, history: Session[]): PlanRoutine {
  const ids = plan.routines.map((routine) => String(routine.id));
  const last = [...history].reverse().find((session) => session.placeId === plan.place && ids.includes(session.workoutId));
  const lastIndex = last ? ids.indexOf(last.workoutId) : -1;
  return plan.routines[(lastIndex + 1) % plan.routines.length];
}

/** Molestia leve: series pendientes con menos carga y aviso de parar si el dolor aumenta. */
export function lightenForPain(item: SessionExercise, zone: Zone): SessionExercise {
  const pending = item.sets.find((set) => !set.done);
  return {
    ...item,
    mildPain: zone,
    normal: item.normal ?? (pending && { weightKg: pending.weightKg, value: pending.value }),
    sets: item.sets.map((set) => (set.done ? set : { ...set, ...lighten(item.exercise, set, MILD_PAIN_LOAD_FACTOR) })),
  };
}

export function hasAdjustableLoad(exercise: Exercise): boolean {
  return exercise.measurement === 'load' && exercise.stepKg > 0;
}

/** Baja el peso si el ejercicio lo admite; si no (peso corporal, bandas, tiempo), baja reps o segundos. */
function lighten(exercise: Exercise, { weightKg, value }: Prescription, factor: number): Prescription {
  if (hasAdjustableLoad(exercise)) {
    return { weightKg: clampWeight(exercise, Math.floor((weightKg * factor) / exercise.stepKg) * exercise.stepKg), value };
  }
  if (exercise.measurement === 'time') {
    return { weightKg, value: Math.max(SECONDS_ROUNDING, Math.round((value * factor) / SECONDS_ROUNDING) * SECONDS_ROUNDING) };
  }
  return { weightKg, value: Math.max(1, Math.round(value * factor)) };
}

/**
 * Lo indicado por el trainer hasta que haya una sesión posterior a su indicación;
 * desde ahí, la progresión automática a partir de lo hecho.
 */
function prescribe(exercise: Exercise, history: Session[], loadKg: number | null, since: number): { prescription: Prescription; basis: PrescriptionBasis } {
  // El cardio dura lo que indica el plan (en FitCoach, según el objetivo): no se alarga solo de sesión en sesión.
  if (exercise.pattern === 'cardio') return { prescription: { weightKg: 0, value: exercise.target.min }, basis: 'trainer' };
  const last = findLastPerformance(history, exercise.id, since);
  const progressed = last && nextPrescription({ ...last, exercise }, last.feedback);
  if (progressed) return { prescription: progressed, basis: 'progression' };
  const weightKg = exercise.measurement === 'load' ? (loadKg ?? exercise.startKg.beginner) : 0;
  return { prescription: { weightKg: clampWeight(exercise, weightKg), value: exercise.target.min }, basis: 'trainer' };
}

export function mildPainZone(exercise: Exercise, pains: PainReport[]): Zone | undefined {
  return pains.find(({ zone, severity }) => severity === 'mild' && exercise.stresses.includes(zone))?.zone;
}

export function strongPainZones(pains: PainReport[]): Zone[] {
  return pains.filter(({ severity }) => severity === 'strong').map(({ zone }) => zone);
}

export interface PlannedExercise {
  slotId: string;
  exercise: Exercise;
  sets: number;
  prescription: Prescription;
  basis: PrescriptionBasis;
  mildPain?: Zone;
  /** Prescripción sin aliviar, si hoy se redujo por molestia o energía baja. */
  normal?: Prescription;
  /** Ejercicio del plan reemplazado hoy por una molestia fuerte. */
  replacedForPain?: { name: string; zone: Zone };
}

/** Rutina de hoy: la del plan, ajustada por energía y molestias del día. */
export interface Plan {
  routine: PlanRoutine;
  place: PlanPlace;
  exercises: PlannedExercise[];
  /** Ejercicios del plan quitados hoy por una molestia fuerte sin alternativa posible. */
  removedForPain: { name: string; zone: Zone }[];
}

interface DayAdjustments {
  lowEnergy: boolean;
  pains: PainReport[];
}

interface PlanInput {
  slotId: string;
  exercise: Exercise;
  sets: number;
  loadKg: number | null;
  since: number;
}

function planExercise({ slotId, exercise, sets, loadKg, since }: PlanInput, history: Session[], day: DayAdjustments): PlannedExercise {
  const { prescription, basis } = prescribe(exercise, history, loadKg, since);
  const mildPain = mildPainZone(exercise, day.pains);
  let adjusted = prescription;
  if (day.lowEnergy && hasAdjustableLoad(exercise)) adjusted = lighten(exercise, adjusted, LOW_ENERGY_LOAD_FACTOR);
  if (mildPain) adjusted = lighten(exercise, adjusted, MILD_PAIN_LOAD_FACTOR);
  return {
    slotId,
    exercise,
    sets: day.lowEnergy ? Math.max(MIN_SETS, sets - 1) : sets,
    prescription: adjusted,
    basis,
    normal: adjusted.weightKg === prescription.weightKg && adjusted.value === prescription.value ? undefined : prescription,
    mildPain,
  };
}

/**
 * Arma la rutina del plan para hoy. Una molestia fuerte reemplaza el ejercicio por otro del mismo
 * patrón o músculo que no exija esa zona (con el equipo del lugar); si no hay ninguno, se quita.
 */
export function planRoutine(routine: PlanRoutine, place: PlanPlace, setup: TrainingSetup, history: Session[], dayCheck?: DayCheck): Plan {
  const day: DayAdjustments = { lowEnergy: dayCheck?.energy === 'low', pains: dayCheck?.pains ?? [] };
  const strong = strongPainZones(day.pains);
  const constraints = constraintsFor(place, setup, strong);
  const used = new Set(routine.exercises.map(({ exercise }) => exercise.id));
  const exercises: PlannedExercise[] = [];
  const removedForPain: Plan['removedForPain'] = [];

  for (const item of routine.exercises) {
    const slotId = String(item.id);
    const zone = item.exercise.stresses.find((candidate) => strong.includes(candidate));
    if (!zone) {
      exercises.push(planExercise({ slotId, exercise: item.exercise, sets: item.sets, loadKg: item.loadKg, since: item.prescribedAt }, history, day));
      continue;
    }
    const [alternative] = findAlternatives(item.exercise, constraints, used);
    if (!alternative) {
      removedForPain.push({ name: item.exercise.name, zone });
      continue;
    }
    used.add(alternative.id);
    exercises.push({
      ...planExercise({ slotId, exercise: alternative, sets: item.sets, loadKg: null, since: 0 }, history, day),
      replacedForPain: { name: item.exercise.name, zone },
    });
  }

  return { routine, place, exercises, removedForPain };
}

/** Lo que toma una serie con su descanso: las de tiempo duran lo programado (un bloque de cardio, varios minutos). */
function setSeconds(exercise: Exercise): number {
  const work = exercise.measurement === 'time' ? exercise.target.min : WORK_SECONDS_PER_SET;
  return exercise.restSeconds + work;
}

export interface ExerciseLoad {
  exercise: Exercise;
  sets: number;
}

/**
 * Duración estimada de la sesión: las series con su descanso, más el calentamiento y lo que toma pasar de un ejercicio al
 * siguiente (cambiar de máquina, montar las pesas). Sin eso, la cuenta quedaba 10 a 15 minutos corta.
 */
export function estimateMinutes(exercises: ExerciseLoad[]): number {
  const setsSeconds = exercises.reduce((total, { sets, exercise }) => total + sets * setSeconds(exercise), 0);
  const seconds = exercises.length === 0 ? 0 : setsSeconds + WARMUP_SECONDS + exercises.length * TRANSITION_SECONDS;
  return Math.max(DURATION_ROUNDING_MINUTES, Math.round(seconds / 60 / DURATION_ROUNDING_MINUTES) * DURATION_ROUNDING_MINUTES);
}

export function muscles(exercises: ExerciseLoad[]): string[] {
  return [...new Set(exercises.map(({ exercise }) => exercise.muscle))];
}

export function sessionLoads(session: Session): ExerciseLoad[] {
  return session.exercises.map(({ exercise, sets }) => ({ exercise, sets: sets.length }));
}

function toSessionExercise(planned: PlannedExercise, createId: () => string): SessionExercise {
  const { weightKg, value } = planned.prescription;
  return {
    slotId: planned.slotId,
    exercise: planned.exercise,
    basis: planned.basis,
    mildPain: planned.mildPain,
    normal: planned.normal,
    replacedForPain: planned.replacedForPain,
    planned: { weightKg, value },
    sets: Array.from({ length: planned.sets }, () => ({ id: createId(), weightKg, value, done: false })),
  };
}

/** Reemplazo por molestia durante la sesión: mismo número de series, carga según su propio historial. */
export function buildReplacement(
  slotId: string,
  exercise: Exercise,
  setCount: number,
  history: Session[],
  pains: PainReport[],
  createId: () => string,
): SessionExercise {
  return toSessionExercise(planExercise({ slotId, exercise, sets: setCount, loadKg: null, since: 0 }, history, { lowEnergy: false, pains }), createId);
}

/** Con series hechas solo se toma el descanso nuevo: cambiar series, reps o carga a mitad de sesión confundiría lo ya registrado. */
function applyRestTimes(session: Session, routine: PlanRoutine): Session {
  const plannedBySlot = new Map(routine.exercises.map((item) => [String(item.id), item.exercise]));
  let changed = false;
  const exercises = session.exercises.map((item) => {
    const planned = plannedBySlot.get(item.slotId);
    if (!planned || planned.id !== item.exercise.id || planned.restSeconds === item.exercise.restSeconds) return item;
    changed = true;
    return { ...item, exercise: { ...item.exercise, restSeconds: planned.restSeconds } };
  });
  return changed ? { ...session, exercises } : session;
}

/**
 * Si el trainer cambia el plan con una sesión abierta pero sin series hechas, la sesión se vuelve
 * a armar con lo nuevo (mismo inicio, energía, molestias y ejercicios saltados). Con series hechas
 * solo se actualiza el descanso.
 */
export function refreshSession(session: Session, setup: TrainingSetup, history: Session[], createId: () => string): Session {
  const routine = findRoutine(setup, session.placeId, session.workoutId);
  if (!routine) return session;
  if (session.exercises.some((item) => item.sets.some((set) => set.done))) return applyRestTimes(session, routine);

  const dayCheck: DayCheck = { energy: session.lowEnergy ? 'low' : 'normal', pains: session.pains };
  const plan = planRoutine(routine, session.placeId, setup, history, dayCheck);
  const skipped = new Set(session.skippedSlots ?? []);
  const exercises = plan.exercises.filter((planned) => !skipped.has(planned.slotId));
  if (exercises.length === 0) return session;

  return {
    ...createSession({ ...plan, exercises }, dayCheck, session.startedAt, createId),
    id: session.id,
    skippedSlots: session.skippedSlots,
    pausedAt: session.pausedAt,
    pausedMs: session.pausedMs,
  };
}

export function createSession(plan: Plan, dayCheck: DayCheck | undefined, now: number, createId: () => string): Session {
  return {
    id: createId(),
    workoutId: String(plan.routine.id),
    name: plan.routine.name,
    placeId: plan.place,
    startedAt: now,
    currentExerciseIndex: 0,
    pains: dayCheck?.pains ?? [],
    lowEnergy: dayCheck?.energy === 'low',
    removedForPain: plan.removedForPain.length > 0 ? plan.removedForPain : undefined,
    exercises: plan.exercises.map((planned) => toSessionExercise(planned, createId)),
  };
}
