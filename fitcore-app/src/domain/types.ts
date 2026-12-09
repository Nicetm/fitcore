export type Measurement = 'load' | 'reps' | 'time';

/** Esfuerzo percibido al terminar un ejercicio; la progresión lo traduce a repeticiones en reserva (RIR). */
export type Feedback = 'very-easy' | 'easy' | 'moderate' | 'failure' | 'missed';

export type WeightUnit = 'kg' | 'lb';

export type Goal = 'muscle' | 'fat-loss' | 'recomp';

export type Experience = 'none' | 'under-year' | 'over-year';

/** Nivel de cargas derivado de la experiencia. */
export type Level = 'beginner' | 'intermediate';

export type SessionMinutes = 30 | 60 | 90 | 120;

export type PlaceKind = 'gym' | 'home' | 'outdoor';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'bench'
  | 'rack'
  | 'pullup-bar'
  | 'bands'
  | 'kettlebell'
  | 'trx'
  | 'machine'
  | 'cable';

/** Zonas del cuerpo que un ejercicio puede cargar o que pueden molestar. */
export type Zone =
  | 'neck'
  | 'shoulder'
  | 'elbow'
  | 'wrist'
  | 'upper-back'
  | 'ribs'
  | 'lumbar'
  | 'hip'
  | 'knee'
  | 'ankle';

/** Leve: se mantiene el ejercicio con menos carga. Fuerte: se reemplaza. */
export type Severity = 'mild' | 'strong';

export type Energy = 'low' | 'normal' | 'high';

/** Patrón de movimiento: define el hueco de la rutina y las alternativas válidas. */
export type Pattern =
  | 'horizontal-push'
  | 'vertical-push'
  | 'vertical-pull'
  | 'horizontal-pull'
  | 'shoulder-raise'
  | 'squat'
  | 'lunge'
  | 'knee-extension'
  | 'hinge'
  | 'knee-flexion'
  | 'elbow-flexion'
  | 'elbow-extension'
  | 'core-front'
  | 'core-side';

export interface Range {
  min: number;
  max: number;
}

/** Todas las cargas se expresan en kg. `target` son repeticiones o segundos según `measurement`. */
export interface Exercise {
  id: string;
  name: string;
  /** Grupo muscular general, para agrupar la rutina («Brazos»). */
  muscle: string;
  /** Músculos que trabaja, el principal primero («Bíceps», «Braquial», «Antebrazo»). */
  works: string[];
  pattern: Pattern;
  /** Equipo necesario (todo); vacío = peso corporal. */
  requires: Equipment[];
  /** Zonas que el ejercicio exige (articulaciones y zonas sensibles): se evita o se aliviana si molestan. */
  stresses: Zone[];
  /** Requiere técnica previa: no se propone a quien nunca entrenó con pesas. */
  advanced?: boolean;
  measurement: Measurement;
  stepKg: number;
  minWeightKg: number;
  maxWeightKg?: number;
  /** Carga inicial por nivel cuando aún no hay historial del ejercicio. */
  startKg: Record<Level, number>;
  target: Range;
  restSeconds: number;
}

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  equipment: Equipment[];
}

export interface Profile {
  version: 2;
  goal: Goal;
  experience: Experience;
  daysPerWeek: number;
  minutes: SessionMinutes;
  places: Place[];
  activePlaceId: string;
  /** Lesiones permanentes: se evitan siempre los ejercicios que cargan estas zonas. */
  careZones: Zone[];
  /** Ejercicios marcados «No recomendar más». */
  excluded: string[];
  /** Cambios «Siempre»: hueco de rutina → ejercicio elegido. */
  swaps: Record<string, string>;
  /** Avisos de molestia repetida descartados por el usuario. */
  dismissedPainAlerts: Zone[];
  askDayCheck: boolean;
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
}

export interface SessionExercise {
  /** Hueco de la rutina que ocupa; permite guardar un cambio «Siempre». */
  slotId: string;
  exercise: Exercise;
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
  workoutId: string;
  name: string;
  placeId: string;
  startedAt: number;
  finishedAt?: number;
  currentExerciseIndex: number;
  exercises: SessionExercise[];
  /** Molestias reportadas hoy (antes de empezar o durante la sesión). */
  pains: PainReport[];
  /** Energía baja declarada al empezar: sesión con una serie menos y menos peso. */
  lowEnergy?: boolean;
  /** Ejercicios quitados hoy por una molestia sin alternativa posible; se informan al usuario. */
  removedForPain?: { name: string; zone: Zone }[];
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
