import type { Equipment, Exercise, Zone } from '@fitcore/shared/catalog';
import type { PlanPlace, Weekday } from '@fitcore/shared/plan';

export type { Equipment, Exercise, Level, Measurement, Pattern, Range, Zone } from '@fitcore/shared/catalog';
export type { PlanPlace, Weekday } from '@fitcore/shared/plan';

/** Esfuerzo percibido al terminar un ejercicio; la progresión lo traduce a repeticiones en reserva (RIR). */
export type Feedback = 'very-easy' | 'easy' | 'moderate' | 'failure' | 'missed';

export type WeightUnit = 'kg' | 'lb';

export type PrescriptionBasis = 'trainer' | 'progression';

/** Leve: se mantiene el ejercicio con menos carga. Fuerte: se reemplaza. */
export type Severity = 'mild' | 'strong';

export type Energy = 'low' | 'normal' | 'high';

/** Ejercicio del plan que armó el trainer; `exercise` ya trae el rango y el descanso indicados. */
export interface PlanExercise {
  id: number;
  exercise: Exercise;
  sets: number;
  /** Carga inicial indicada por el trainer (vacía en ejercicios sin peso). */
  loadKg: number | null;
  /** Desde cuándo rige lo indicado: la app progresa con lo hecho después de esta fecha. */
  prescribedAt: number;
}

export interface PlanRoutine {
  id: number;
  name: string;
  /** Días de la semana en que toca; vacío en planes sin días asignados. */
  days: Weekday[];
  exercises: PlanExercise[];
}

export interface TrainingPlan {
  place: PlanPlace;
  routines: PlanRoutine[];
}

/** Lo que define el trainer en la web: planes y datos de la última evaluación. */
export interface TrainingSetup {
  plans: TrainingPlan[];
  /** Zonas a cuidar: no se proponen reemplazos que las exijan. */
  careZones: Zone[];
  homeEquipment: Equipment[];
  /** Sesiones por semana acordadas con el trainer. */
  daysPerWeek: number | null;
}

/** Rutina que el usuario eligió hacer el día de `chosenAt` en lugar de la asignada (solo FitCoach). */
export interface ChosenRoutine {
  place: PlanPlace;
  /** `PlanRoutine.id` como texto. */
  workoutId: string;
  chosenAt: number;
}

/** Un día que el cliente pasó a otro: las rutinas que tocaban `from` se hacen en `to`. Son el inicio de cada día, en ms. */
export interface MovedDay {
  from: number;
  to: number;
}

/** Preferencias del cliente en este teléfono. */
export interface Preferences {
  version: 3;
  place: PlanPlace;
  /** Avisos de molestia repetida descartados por el cliente. */
  dismissedPainAlerts: Zone[];
  askDayCheck: boolean;
  chosenRoutine?: ChosenRoutine;
  /** Días pasados a otro; solo rigen esa vez, el plan de las semanas siguientes no cambia. */
  movedDays?: MovedDay[];
}

export interface PainReport {
  zone: Zone;
  severity: Severity;
}

/** Estado del día (opcional) antes de empezar la sesión. */
export interface DayCheck {
  energy: Energy;
  pains: PainReport[];
}

/** `value` son repeticiones o segundos según la medición del ejercicio. */
export interface WorkSet {
  id: string;
  weightKg: number;
  value: number;
  done: boolean;
  /** Lo que tomó la serie entre ▶ y ✓ (sin pausas). Falta si se marcó sin cronometrar. */
  durationMs?: number;
}

export interface SessionExercise {
  /** Ejercicio del plan que ocupa (se mantiene aunque se reemplace por molestia). */
  slotId: string;
  exercise: Exercise;
  /** De dónde salió la carga de hoy: lo indicado por el trainer o la progresión automática. */
  basis?: PrescriptionBasis;
  /** Lo programado para hoy al empezar (las series pueden ajustarse después). Falta en sesiones anteriores. */
  planned?: { weightKg: number; value: number };
  sets: WorkSet[];
  feedback?: Feedback;
  /** Zona con molestia leve: la carga se redujo y se recomienda parar si el dolor aumenta. */
  mildPain?: Zone;
  /** Ejercicio al que reemplazó hoy por una molestia fuerte en esa zona. */
  replacedForPain?: { name: string; zone: Zone };
  /** Prescripción sin aliviar cuando hoy se bajó por molestia o energía; la próxima sesión vuelve a ella. */
  normal?: { weightKg: number; value: number };
}

export interface RestState {
  startedAt: number;
  endsAt: number;
}

export interface SetTimer {
  exerciseIndex: number;
  setIndex: number;
  /** Fin de la cuenta de preparación e inicio del tiempo de trabajo. */
  workStartsAt: number;
  endsAt: number;
}

export interface Session {
  id: string;
  /** Rutina del plan (`PlanRoutine.id`) como texto. */
  workoutId: string;
  name: string;
  placeId: PlanPlace;
  startedAt: number;
  finishedAt?: number;
  /** Sesión en pausa desde este momento: los cronómetros se detienen. */
  pausedAt?: number;
  /** Tiempo total en pausa; no cuenta en la duración de la sesión. */
  pausedMs?: number;
  currentExerciseIndex: number;
  exercises: SessionExercise[];
  /** Molestias reportadas hoy (antes de empezar o durante la sesión). */
  pains: PainReport[];
  /** Energía baja declarada al empezar: sesión con una serie menos y menos peso. */
  lowEnergy?: boolean;
  /** Ejercicios quitados hoy por una molestia sin alternativa posible; se informan al usuario. */
  removedForPain?: { name: string; zone: Zone }[];
  /** Ejercicios del plan (`slotId`) quitados hoy con «Saltar hoy» antes de hacer series. */
  skippedSlots?: string[];
  rest?: RestState;
  /** Serie de repeticiones iniciada con ▶ y aún sin terminar; el descanso parte al terminarla. */
  startedSet?: { exerciseIndex: number; setIndex: number; startedAt: number };
  /** Cronómetro de una serie por tiempo; al terminar la serie se marca sola. */
  setTimer?: SetTimer;
  /** Ejercicio recién completado: se ofrece su valoración hasta pasar al siguiente. */
  completedExerciseIndex?: number;
  /** Fin de la cuenta de valoración; al vencer se pasa solo al siguiente ejercicio. */
  ratingEndsAt?: number;
}
