import { ALL_EQUIPMENT, CATALOG, type Equipment, type Exercise, type Pattern, type Zone } from '@fitcore/shared/catalog';
import type { PlanExercise, PlanRoutine, TrainingPlan, TrainingSetup } from '@fitcore/training/domain/types';
import type { Goal, Place, Practice, Profile } from './types';

/** Un ejercicio se elige entre los patrones de movimiento de su casilla, en ese orden. */
type Slot = Pattern[];

interface DayTemplate {
  name: string;
  slots: Slot[];
}

const FULL_BODY: DayTemplate = {
  name: 'Cuerpo completo',
  slots: [['squat', 'lunge'], ['horizontal-push'], ['hinge'], ['horizontal-pull', 'vertical-pull'], ['vertical-push', 'shoulder-raise'], ['core-front', 'core-side']],
};
const UPPER: DayTemplate = {
  name: 'Torso',
  slots: [['horizontal-push'], ['horizontal-pull'], ['vertical-push'], ['vertical-pull'], ['elbow-flexion'], ['elbow-extension']],
};
const LOWER: DayTemplate = {
  name: 'Pierna',
  slots: [['squat'], ['hinge'], ['lunge', 'knee-extension'], ['knee-flexion', 'hip-isolation'], ['calf-raise'], ['core-front', 'core-side']],
};
const PUSH: DayTemplate = {
  name: 'Empuje',
  slots: [['horizontal-push'], ['vertical-push'], ['horizontal-push'], ['shoulder-raise'], ['elbow-extension']],
};
const PULL: DayTemplate = {
  name: 'Tirón',
  slots: [['vertical-pull'], ['horizontal-pull'], ['horizontal-pull'], ['elbow-flexion'], ['core-front', 'core-side']],
};

/** Con pocos días se entrena todo el cuerpo cada vez; con más, se reparte para dar descanso a cada zona. */
function splitFor(daysPerWeek: number): DayTemplate[] {
  if (daysPerWeek <= 3) return [FULL_BODY];
  if (daysPerWeek === 4) return [UPPER, LOWER];
  return [PUSH, PULL, LOWER];
}

const SETS_BY_GOAL: Record<Goal, number> = { fuerza: 4, ganar_musculo: 3, recomposicion: 3, bajar_grasa: 3, salud: 2 };

/** Variantes de una misma plantilla en la semana: «Torso A», «Torso B». */
const VARIANT_LETTERS = 'ABCDEFG';

/** Ids de los ejercicios del plan: únicos en todo el plan (lugar, rutina y casilla). */
const PLACE_ID_BASE: Record<Place, number> = { gimnasio: 10_000, casa: 20_000 };
const ROUTINE_ID_STEP = 100;

/** Ejercicios de la colección propia que se pueden hacer con ese equipo y no cargan las zonas que hay que cuidar. */
function availableExercises(equipment: Equipment[], careZones: Zone[]): Exercise[] {
  return CATALOG.filter(
    (exercise) =>
      !exercise.advanced &&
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
  const candidates = slot.flatMap((pattern) => pool.filter((exercise) => exercise.pattern === pattern && !used.has(exercise.id)));
  if (candidates.length === 0) return undefined;
  const best = Math.min(...candidates.map(tier));
  const preferred = candidates.filter((exercise) => tier(exercise) === best);
  return preferred[variant % preferred.length];
}

/**
 * Plan de un lugar: una rutina por cada día que eligió, repartida según cuántos días entrena. Cuando una
 * plantilla se repite en la semana, cada vez usa otros ejercicios del mismo patrón.
 */
function planFor(practice: Practice, profile: Profile): TrainingPlan {
  const split = splitFor(practice.days.length);
  const pool = availableExercises(practice.place === 'gimnasio' ? ALL_EQUIPMENT : profile.homeEquipment, profile.careZones);
  const repeats = practice.days.length > split.length;

  const routines: PlanRoutine[] = practice.days.map((day, dayIndex) => {
    const template = split[dayIndex % split.length];
    const variant = Math.floor(dayIndex / split.length);
    const id = PLACE_ID_BASE[practice.place] + dayIndex * ROUTINE_ID_STEP;
    const used = new Set<string>();
    const exercises: PlanExercise[] = [];
    template.slots.forEach((slot, slotIndex) => {
      const exercise = pickFor(slot, pool, variant, used);
      if (!exercise) return;
      used.add(exercise.id);
      exercises.push({ id: id + slotIndex + 1, exercise, sets: SETS_BY_GOAL[profile.goal], loadKg: null, prescribedAt: 0 });
    });
    return { id, name: repeats ? `${template.name} ${VARIANT_LETTERS[variant]}` : template.name, days: [day], exercises };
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
