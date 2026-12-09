import { constraintsFor, resolveSlots, type ReplaceReason, type Resolution, type Slot } from './adaptation';
import { findLastPerformance } from './history';
import { clampWeight, nextPrescription, type Prescription } from './progression';
import type { DayCheck, Exercise, Level, Pattern, PainReport, Profile, Session, SessionExercise, SessionMinutes, Zone } from './types';

/** Tiempo estimado de ejecución por serie, usado para calcular la duración de la rutina. */
const WORK_SECONDS_PER_SET = 45;
const DURATION_ROUNDING_MINUTES = 5;
const MIN_SETS = 2;
/** Series por ejercicio según duración; la cantidad de ejercicios se ajusta al tiempo disponible. */
const SETS_BY_MINUTES: Record<SessionMinutes, number> = { 30: 3, 60: 4, 90: 4, 120: 5 };
/** Sin experiencia: descansos más amplios. */
const BEGINNER_EXTRA_REST_SECONDS = 30;
/** Bajar grasa: más repeticiones y descansos más cortos. */
const FAT_LOSS_EXTRA_REPS = 2;
const FAT_LOSS_REST_FACTOR = 0.75;
const MIN_REST_SECONDS = 45;
const REST_ROUNDING_SECONDS = 15;
const LOW_ENERGY_LOAD_FACTOR = 0.9;
const MILD_PAIN_LOAD_FACTOR = 0.8;
const SECONDS_ROUNDING = 5;

export interface Workout {
  id: string;
  name: string;
  /** Huecos por prioridad: con menos tiempo se usan los primeros. */
  patterns: Pattern[];
}

function workout(id: string, name: string, patterns: Pattern[]): Workout {
  return { id, name, patterns };
}

/** Tipo de rutina según días por semana: 2–3 cuerpo completo, 4 torso/pierna, 5–6 empuje/tirón/pierna. */
const PROGRAMS: { maxDays: number; workouts: Workout[] }[] = [
  {
    maxDays: 3,
    workouts: [
      workout('full-body-a', 'Cuerpo completo A', [
        'squat', 'horizontal-push', 'vertical-pull', 'hinge', 'shoulder-raise', 'core-front',
        'lunge', 'horizontal-pull', 'elbow-flexion', 'elbow-extension', 'knee-extension', 'core-side',
      ]),
      workout('full-body-b', 'Cuerpo completo B', [
        'hinge', 'vertical-push', 'horizontal-pull', 'lunge', 'elbow-flexion', 'core-side',
        'squat', 'horizontal-push', 'vertical-pull', 'knee-flexion', 'elbow-extension', 'core-front',
      ]),
      workout('full-body-c', 'Cuerpo completo C', [
        'squat', 'horizontal-push', 'horizontal-pull', 'knee-flexion', 'elbow-extension', 'core-front',
        'hinge', 'vertical-push', 'vertical-pull', 'lunge', 'shoulder-raise', 'elbow-flexion',
      ]),
    ],
  },
  {
    maxDays: 4,
    workouts: [
      workout('upper', 'Torso', [
        'horizontal-push', 'horizontal-pull', 'vertical-push', 'vertical-pull', 'elbow-flexion', 'elbow-extension',
        'shoulder-raise', 'horizontal-push', 'horizontal-pull', 'elbow-flexion', 'elbow-extension', 'core-front',
      ]),
      workout('lower', 'Pierna', [
        'squat', 'hinge', 'lunge', 'knee-flexion', 'knee-extension', 'core-front',
        'squat', 'hinge', 'lunge', 'knee-extension', 'knee-flexion', 'core-side',
      ]),
    ],
  },
  {
    maxDays: 7,
    workouts: [
      workout('push', 'Empuje', [
        'horizontal-push', 'vertical-push', 'horizontal-push', 'shoulder-raise', 'elbow-extension', 'core-front',
        'vertical-push', 'elbow-extension', 'shoulder-raise', 'horizontal-push', 'elbow-extension', 'core-side',
      ]),
      workout('pull', 'Tirón', [
        'vertical-pull', 'horizontal-pull', 'horizontal-pull', 'elbow-flexion', 'shoulder-raise', 'core-side',
        'vertical-pull', 'elbow-flexion', 'horizontal-pull', 'hinge', 'elbow-flexion', 'core-front',
      ]),
      workout('legs', 'Pierna', [
        'squat', 'hinge', 'lunge', 'knee-flexion', 'knee-extension', 'core-front',
        'squat', 'hinge', 'lunge', 'knee-extension', 'knee-flexion', 'core-side',
      ]),
    ],
  },
];

function programFor(daysPerWeek: number): Workout[] {
  return (PROGRAMS.find(({ maxDays }) => daysPerWeek <= maxDays) ?? PROGRAMS[PROGRAMS.length - 1]).workouts;
}

export function findWorkout(workoutId: string): Workout | undefined {
  return PROGRAMS.flatMap(({ workouts }) => workouts).find((candidate) => candidate.id === workoutId);
}

/** Siguiente rutina de la rotación según la última sesión registrada del mismo programa. */
export function nextWorkout(profile: Profile, history: Session[]): Workout {
  const workouts = programFor(profile.daysPerWeek);
  const last = history.at(-1);
  const lastIndex = last ? workouts.findIndex((candidate) => candidate.id === last.workoutId) : -1;
  return workouts[(lastIndex + 1) % workouts.length];
}

export function levelFor(profile: Profile): Level {
  return profile.experience === 'over-year' ? 'intermediate' : 'beginner';
}

function roundRest(seconds: number): number {
  return Math.max(MIN_REST_SECONDS, Math.round(seconds / REST_ROUNDING_SECONDS) * REST_ROUNDING_SECONDS);
}

/** Ajustes por objetivo y experiencia sobre la ficha del catálogo. */
export function adjustExercise(exercise: Exercise, profile: Profile): Exercise {
  let { restSeconds, target } = exercise;
  if (profile.goal === 'fat-loss') {
    restSeconds = roundRest(restSeconds * FAT_LOSS_REST_FACTOR);
    if (exercise.measurement !== 'time') target = { min: target.min + FAT_LOSS_EXTRA_REPS, max: target.max + FAT_LOSS_EXTRA_REPS };
  }
  if (profile.experience === 'none') restSeconds += BEGINNER_EXTRA_REST_SECONDS;
  return { ...exercise, restSeconds, target };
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

/** Prescripción base: progresión desde la última vez o la carga inicial del nivel. */
export function prescribe(exercise: Exercise, history: Session[], profile: Profile): Prescription {
  const last = findLastPerformance(history, exercise.id);
  const progressed = last && nextPrescription({ ...last, exercise }, last.feedback);
  return progressed ?? { weightKg: exercise.startKg[levelFor(profile)], value: exercise.target.min };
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
  instead?: { exercise: Exercise; reason: ReplaceReason };
  mildPain?: Zone;
  /** Prescripción sin aliviar, si hoy se redujo por molestia o energía baja. */
  normal?: Prescription;
}

export interface Plan {
  workout: Workout;
  placeId: string;
  exercises: PlannedExercise[];
  omitted: Resolution['omitted'];
}

interface DayAdjustments {
  /** Series por ejercicio según la duración elegida. */
  sets: number;
  lowEnergy: boolean;
  pains: PainReport[];
}

function planExercise(
  slotId: string,
  base: Exercise,
  history: Session[],
  profile: Profile,
  day: DayAdjustments,
): Omit<PlannedExercise, 'instead'> {
  const exercise = adjustExercise(base, profile);
  const prescription = prescribe(exercise, history, profile);
  const mildPain = mildPainZone(exercise, day.pains);
  let adjusted = prescription;
  if (day.lowEnergy && hasAdjustableLoad(exercise)) adjusted = lighten(exercise, adjusted, LOW_ENERGY_LOAD_FACTOR);
  if (mildPain) adjusted = lighten(exercise, adjusted, MILD_PAIN_LOAD_FACTOR);
  return {
    slotId,
    exercise,
    sets: day.lowEnergy ? Math.max(MIN_SETS, day.sets - 1) : day.sets,
    prescription: adjusted,
    normal: adjusted.weightKg === prescription.weightKg && adjusted.value === prescription.value ? undefined : prescription,
    mildPain,
  };
}

export function planWorkout(selected: Workout, profile: Profile, history: Session[], dayCheck?: DayCheck): Plan {
  const pains = dayCheck?.pains ?? [];
  const sets = SETS_BY_MINUTES[profile.minutes];
  const day: DayAdjustments = { sets, lowEnergy: dayCheck?.energy === 'low', pains };
  const slots: Slot[] = selected.patterns.map((pattern, index) => ({ id: `${selected.id}-${index}`, pattern }));
  const resolution = resolveSlots(slots, profile, constraintsFor(profile, strongPainZones(pains)));
  const exercises = fitToMinutes(
    resolution.exercises.map(({ slotId, exercise, instead }) => ({ ...planExercise(slotId, exercise, history, profile, day), instead })),
    sets,
    profile.minutes,
  );
  const lastSlot = slotIndex(slots, exercises.at(-1)?.slotId);

  return {
    workout: selected,
    placeId: profile.activePlaceId,
    omitted: resolution.omitted.filter(({ slotId }) => slotIndex(slots, slotId) < lastSlot),
    exercises,
  };
}

function slotIndex(slots: Slot[], slotId: string | undefined): number {
  return slots.findIndex(({ id }) => id === slotId);
}

function setSeconds(exercise: Exercise): number {
  return exercise.restSeconds + WORK_SECONDS_PER_SET;
}

/**
 * Agrega ejercicios en orden de prioridad mientras quepan en la duración elegida. Se calcula con las
 * series normales para que la energía baja acorte la sesión en vez de sumar ejercicios.
 */
function fitToMinutes(planned: PlannedExercise[], sets: number, minutes: SessionMinutes): PlannedExercise[] {
  const budget = minutes * 60;
  let used = 0;
  return planned.filter(({ exercise }, index) => {
    const cost = sets * setSeconds(exercise);
    if (index > 0 && used + cost > budget) return false;
    used += cost;
    return true;
  });
}

export interface ExerciseLoad {
  exercise: Exercise;
  sets: number;
}

export function estimateMinutes(exercises: ExerciseLoad[]): number {
  const seconds = exercises.reduce(
    (total, { sets, exercise }) => total + sets * setSeconds(exercise),
    0,
  );
  return Math.max(DURATION_ROUNDING_MINUTES, Math.round(seconds / 60 / DURATION_ROUNDING_MINUTES) * DURATION_ROUNDING_MINUTES);
}

export function muscles(exercises: ExerciseLoad[]): string[] {
  return [...new Set(exercises.map(({ exercise }) => exercise.muscle))];
}

export function sessionLoads(session: Session): ExerciseLoad[] {
  return session.exercises.map(({ exercise, sets }) => ({ exercise, sets: sets.length }));
}

function toSessionExercise(planned: Omit<PlannedExercise, 'instead'>, createId: () => string): SessionExercise {
  const { weightKg, value } = planned.prescription;
  return {
    slotId: planned.slotId,
    exercise: planned.exercise,
    mildPain: planned.mildPain,
    normal: planned.normal,
    sets: Array.from({ length: planned.sets }, () => ({ id: createId(), weightKg, value, done: false })),
  };
}

/** Ejercicio listo para la sesión en curso (cambios y reemplazos por molestia). */
export function buildSessionExercise(
  slotId: string,
  base: Exercise,
  setCount: number,
  history: Session[],
  profile: Profile,
  pains: PainReport[],
  createId: () => string,
): SessionExercise {
  return toSessionExercise(planExercise(slotId, base, history, profile, { sets: setCount, lowEnergy: false, pains }), createId);
}

export function createSession(plan: Plan, dayCheck: DayCheck | undefined, now: number, createId: () => string): Session {
  return {
    id: createId(),
    workoutId: plan.workout.id,
    name: plan.workout.name,
    placeId: plan.placeId,
    startedAt: now,
    currentExerciseIndex: 0,
    pains: dayCheck?.pains ?? [],
    lowEnergy: dayCheck?.energy === 'low',
    exercises: plan.exercises.map((planned) => toSessionExercise(planned, createId)),
  };
}
