import { ALL_EQUIPMENT, CATALOG, getExercise, type Equipment, type Exercise, type Level, type Pattern, type Zone } from '@fitcore/shared/catalog';
import type { PlanExercise, PlanRoutine, TrainingPlan, TrainingSetup } from '@fitcore/training/domain/types';
import { DAY_FOCUS_LABELS, DAY_FOCUSES } from './labels';
import type { CardioMachine, DayFocus, Experience, Goal, Place, Practice, Profile, TrainingDay } from './types';

/**
 * Casilla de la rutina: un ejercicio de esos patrones de movimiento, en ese orden, o uno de esos ejercicios en
 * particular (los clásicos con el propio peso, que van además del ejercicio con carga del mismo patrón).
 */
type Slot = Pattern[] | { exerciseIds: string[] };

const CORE_SLOT: Slot = ['core-front'];

/** Rutina de pesas de cada foco del día (el cardio va aparte). */
const WEIGHT_SLOTS: Record<Exclude<DayFocus, 'cardio'>, Slot[]> = {
  completo: [['squat', 'lunge'], ['horizontal-push'], ['hinge'], ['horizontal-pull', 'vertical-pull'], ['vertical-push', 'shoulder-raise'], ['core-front', 'core-side']],
  superior: [
    ['horizontal-push'],
    ['horizontal-pull'],
    ['vertical-push'],
    ['vertical-pull'],
    { exerciseIds: ['push-up', 'incline-push-up'] },
    { exerciseIds: ['pull-up', 'band-assisted-pull-up'] },
    ['elbow-flexion'],
    ['elbow-extension'],
    CORE_SLOT,
  ],
  inferior: [['squat'], ['hinge'], ['lunge'], ['knee-extension'], ['knee-flexion'], ['hip-isolation'], ['calf-raise'], CORE_SLOT],
};

const SETS_BY_GOAL: Record<Goal, number> = { fuerza: 4, ganar_musculo: 3, recomposicion: 3, bajar_grasa: 3, salud: 2 };

/** Quien recién empieza hace una serie menos; quien lleva más de un año, una más. */
const EXTRA_SETS_BY_EXPERIENCE: Record<Experience, number> = { nuevo: -1, retomando: 0, 'menos-1': 0, 'mas-1': 1 };
const MIN_SETS = 2;
const MAX_SETS = 5;

function setsFor(profile: Profile): number {
  return Math.min(MAX_SETS, Math.max(MIN_SETS, SETS_BY_GOAL[profile.goal] + EXTRA_SETS_BY_EXPERIENCE[profile.experience]));
}

/** Peso de partida del catálogo que corresponde a la experiencia. */
const LOAD_LEVEL: Record<Experience, Level> = { nuevo: 'beginner', retomando: 'beginner', 'menos-1': 'intermediate', 'mas-1': 'intermediate' };

/**
 * Ajuste del peso de partida a la persona. La fuerza de una mujer es en promedio entre el 50 % y el 70 % de la de un
 * hombre según la zona del cuerpo: se parte del 70 %, que la progresión corrige en pocas sesiones si queda corto. El
 * peso corporal escala el resto, respecto de un adulto de 75 kg y entre −20 % y +20 %.
 */
const FEMALE_LOAD_FACTOR = 0.7;
const REFERENCE_BODYWEIGHT_KG = 75;
const MIN_BODYWEIGHT_FACTOR = 0.8;
const MAX_BODYWEIGHT_FACTOR = 1.2;

/** Peso con que parte el ejercicio mientras no hay sesiones con él; luego manda la progresión. */
function startingLoadKg(exercise: Exercise, profile: Profile): number | null {
  if (exercise.measurement !== 'load') return null;
  const bodyweight = Math.min(MAX_BODYWEIGHT_FACTOR, Math.max(MIN_BODYWEIGHT_FACTOR, profile.weightKg / REFERENCE_BODYWEIGHT_KG));
  const factor = (profile.sex === 'mujer' ? FEMALE_LOAD_FACTOR : 1) * bodyweight;
  return Math.round((exercise.startKg[LOAD_LEVEL[profile.experience]] * factor) / exercise.stepKg) * exercise.stepKg;
}

/** Ejercicio del catálogo para cada forma de hacer cardio. */
const CARDIO_EXERCISE: Record<CardioMachine, string> = { bici: 'spin-bike', trotadora: 'treadmill', eliptica: 'elliptical', 'sin-maquina': 'easy-jog' };

/**
 * Minutos de cardio moderado por sesión. Solo cardio: según la OMS (150 a 300 minutos a la semana), más para bajar
 * grasa. Junto a las pesas, un bloque más corto, mínimo cuando se busca músculo o fuerza, para no restarles energía.
 */
const CARDIO_ONLY_MINUTES: Record<Goal, number> = { bajar_grasa: 45, recomposicion: 40, salud: 30, ganar_musculo: 30, fuerza: 30 };
const CARDIO_WITH_WEIGHTS_MINUTES: Record<Goal, number> = { bajar_grasa: 20, recomposicion: 15, salud: 15, ganar_musculo: 10, fuerza: 10 };

/** El cardio de la rutina (solo, en un día de cardio, o junto a las pesas), con los minutos de su objetivo como punto de partida. */
function cardioExercise(profile: Profile, alone: boolean): Exercise | undefined {
  const exercise = getExercise(CARDIO_EXERCISE[profile.cardioMachine]);
  // Como con las pesas, nada que exija una zona a cuidar.
  if (!exercise || exercise.stresses.some((zone) => profile.careZones.includes(zone))) return undefined;
  const minutes = (alone ? CARDIO_ONLY_MINUTES : CARDIO_WITH_WEIGHTS_MINUTES)[profile.goal];
  return { ...exercise, target: { min: minutes * 60, max: minutes * 60 } };
}

/** Variantes de una misma plantilla en la semana: «Torso A», «Torso B». */
const VARIANT_LETTERS = 'ABCDEFG';

/** Ids de los ejercicios del plan: únicos en todo el plan (lugar, rutina y casilla). */
const PLACE_ID_BASE: Record<Place, number> = { gimnasio: 10_000, casa: 20_000 };
const ROUTINE_ID_STEP = 100;
/** Casilla del cardio dentro de la rutina, aparte de las de pesas (que van de 1 en adelante). */
const CARDIO_SLOT = 99;

/**
 * Ejercicios de la colección propia que se pueden hacer con ese equipo y no cargan las zonas que hay que cuidar. Los
 * técnicos (`advanced`) solo para quien lleva más de un año entrenando.
 */
function availableExercises(equipment: Equipment[], careZones: Zone[], experience: Experience): Exercise[] {
  return CATALOG.filter(
    (exercise) =>
      (!exercise.advanced || experience === 'mas-1') &&
      !exercise.estimated &&
      exercise.requires.every((item) => equipment.includes(item)) &&
      exercise.stresses.every((zone) => !careZones.includes(zone)),
  );
}

/** Equipo que da resistencia liviana: mejor que el peso corporal, pero sin una carga que suba de a kilos. */
const LIGHT_RESISTANCE: Equipment[] = ['bands', 'trx'];

/** Preferencia del ejercicio: primero los de carga (barra, mancuernas, máquinas), luego bandas o TRX, al final peso corporal. */
function tier(exercise: Exercise): number {
  if (exercise.measurement === 'load') return 0;
  return exercise.requires.some((item) => LIGHT_RESISTANCE.includes(item)) ? 1 : 2;
}

/**
 * Ejercicio para la casilla: el mejor nivel de equipo que tenga opciones, y dentro de él, una distinta por
 * variante (A, B…). Si hay menos opciones que variantes, se repite antes que bajar a uno sin carga.
 */
function pickFor(slot: Slot, pool: Exercise[], variant: number, used: Set<string>): Exercise | undefined {
  if (!Array.isArray(slot)) {
    return slot.exerciseIds.flatMap((id) => pool.filter((exercise) => exercise.id === id && !used.has(id)))[0];
  }
  const candidates = slot.flatMap((pattern) => pool.filter((exercise) => exercise.pattern === pattern && !used.has(exercise.id)));
  if (candidates.length === 0) return undefined;
  const best = Math.min(...candidates.map(tier));
  const preferred = candidates.filter((exercise) => tier(exercise) === best);
  return preferred[variant % preferred.length];
}

/** Qué se trabaja el día: solo cardio si eso entrena; si no, lo que eligió para ese día. */
function focusesOf(trainingDay: TrainingDay, profile: Profile): DayFocus[] {
  return profile.training === 'cardio' ? ['cardio'] : trainingDay.focuses;
}

/** Casillas de pesas del día; con superior e inferior juntos, los abdominales van una sola vez (al final). */
function weightSlots(focuses: DayFocus[]): Slot[] {
  if (focuses.includes('completo')) return WEIGHT_SLOTS.completo;
  const upper = focuses.includes('superior') ? WEIGHT_SLOTS.superior : [];
  const lower = focuses.includes('inferior') ? WEIGHT_SLOTS.inferior : [];
  if (upper.length === 0 || lower.length === 0) return [...upper, ...lower];
  return [...upper.filter((slot) => slot !== CORE_SLOT), ...lower];
}

/** «Superior», «Superior y cardio», «Superior, inferior y cardio». */
export function focusesName(focuses: DayFocus[]): string {
  const labels = DAY_FOCUSES.filter((focus) => focuses.includes(focus)).map((focus, index) =>
    index === 0 ? DAY_FOCUS_LABELS[focus] : DAY_FOCUS_LABELS[focus].toLowerCase(),
  );
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

/**
 * Plan de un lugar: una rutina por cada día que eligió, con lo que quiere trabajar ese día. Cuando una combinación se
 * repite en la semana («Superior A», «Superior B»), cada vez usa otros ejercicios del mismo patrón.
 */
function planFor(practice: Practice, profile: Profile): TrainingPlan {
  const pool = availableExercises(practice.place === 'gimnasio' ? ALL_EQUIPMENT : profile.homeEquipment, profile.careZones, profile.experience);
  const sets = setsFor(profile);
  const names = practice.days.map((trainingDay) => focusesName(focusesOf(trainingDay, profile)));

  const routines: PlanRoutine[] = practice.days.map((trainingDay, dayIndex) => {
    const id = PLACE_ID_BASE[practice.place] + dayIndex * ROUTINE_ID_STEP;
    const focuses = focusesOf(trainingDay, profile);
    const slots = weightSlots(focuses);
    // Quien hace cardio y pesas lo suma a cada día de pesas; si no, va donde lo eligió.
    const withCardio = focuses.includes('cardio') || (profile.training === 'ambos' && slots.length > 0);
    const cardio = withCardio ? cardioExercise(profile, slots.length === 0) : undefined;
    const cardioItem: PlanExercise[] = cardio ? [{ id: id + CARDIO_SLOT, exercise: cardio, sets: 1, loadKg: null, prescribedAt: 0 }] : [];
    const variant = names.slice(0, dayIndex).filter((previous) => previous === names[dayIndex]).length;
    const repeats = names.filter((other) => other === names[dayIndex]).length > 1;
    const name = repeats ? `${names[dayIndex]} ${VARIANT_LETTERS[variant]}` : names[dayIndex];
    const day = trainingDay.day;

    const used = new Set<string>();
    const weights: PlanExercise[] = [];
    slots.forEach((slot, slotIndex) => {
      const exercise = pickFor(slot, pool, variant, used);
      if (!exercise) return;
      used.add(exercise.id);
      weights.push({ id: id + slotIndex + 1, exercise, sets, loadKg: startingLoadKg(exercise, profile), prescribedAt: 0 });
    });
    const exercises = profile.cardioOrder === 'antes' ? [...cardioItem, ...weights] : [...weights, ...cardioItem];
    return { id, name, days: [day], exercises };
  });

  return { place: practice.place, routines: routines.filter((routine) => routine.exercises.length > 0) };
}

/**
 * Lo que en FitCore arma el coach, aquí lo arma la app con el perfil: un plan por lugar con sus días,
 * equipo y zonas a cuidar. Depende solo del perfil, así que mientras no cambie el plan es el mismo.
 */
export function buildSetup(profile: Profile): TrainingSetup {
  return {
    plans: profile.practices.map((practice) => planFor(practice, profile)).filter((plan) => plan.routines.length > 0),
    careZones: profile.careZones,
    homeEquipment: profile.homeEquipment,
    daysPerWeek: profile.practices.reduce((total, practice) => total + practice.days.length, 0),
  };
}
