/**
 * Catálogo de ejercicios compartido por la web (el trainer arma los planes) y la app (los ejecuta).
 */
import { libraryExercises } from './exerciseLibrary';
import { LIBRARY_ENTRIES } from './exerciseLibrary.data';

export type Measurement = 'load' | 'reps' | 'time';

/** Nivel de cargas iniciales de referencia. */
export type Level = 'beginner' | 'intermediate';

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
  | 'cable'
  /** Tobilleras para enganchar el pie a la polea baja. */
  | 'ankle-straps';

/** Zonas del cuerpo que un ejercicio puede exigir o que pueden molestar. */
export type Zone = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'upper-back' | 'ribs' | 'lumbar' | 'hip' | 'knee' | 'ankle';

/** Patrón de movimiento: agrupa ejercicios equivalentes para reemplazos. */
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
  | 'core-side'
  | 'shrug'
  | 'calf-raise'
  | 'hip-isolation'
  | 'forearm'
  | 'cardio'
  | 'mobility';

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
  /** Requiere técnica previa: no se propone en reemplazos automáticos. */
  advanced?: boolean;
  /** Viene de la colección de animaciones con patrón y zonas estimados: no se propone en reemplazos automáticos. */
  estimated?: boolean;
  /** Animación de técnica en Exercise Gym GIFs DB (carpeta/identificador), si tiene. */
  media?: string;
  measurement: Measurement;
  stepKg: number;
  minWeightKg: number;
  maxWeightKg?: number;
  /** Carga de referencia cuando el trainer no indicó una. */
  startKg: Record<Level, number>;
  target: Range;
  restSeconds: number;
}

export const ZONES: Zone[] = ['neck', 'shoulder', 'elbow', 'wrist', 'upper-back', 'ribs', 'lumbar', 'hip', 'knee', 'ankle'];

export const ZONE_LABELS: Record<Zone, string> = {
  neck: 'Cuello',
  shoulder: 'Hombro',
  elbow: 'Codo',
  wrist: 'Muñeca y mano',
  'upper-back': 'Espalda alta',
  ribs: 'Costillas',
  lumbar: 'Zona lumbar',
  hip: 'Cadera',
  knee: 'Rodilla',
  ankle: 'Tobillo y pie',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barra y discos',
  dumbbell: 'Mancuernas',
  bench: 'Banco',
  rack: 'Rack o jaula',
  'pullup-bar': 'Barra de dominadas',
  bands: 'Bandas elásticas',
  kettlebell: 'Kettlebell',
  trx: 'TRX',
  machine: 'Máquinas',
  cable: 'Poleas',
  'ankle-straps': 'Tobilleras para polea',
};

export const ALL_EQUIPMENT: Equipment[] = [
  'barbell',
  'dumbbell',
  'bench',
  'rack',
  'pullup-bar',
  'bands',
  'kettlebell',
  'trx',
  'machine',
  'cable',
  'ankle-straps',
];

/** Equipo que se puede tener en casa o al aire libre (máquinas y poleas quedan para el gimnasio). */
export const HOME_EQUIPMENT: Equipment[] = ['dumbbell', 'barbell', 'bench', 'rack', 'pullup-bar', 'bands', 'kettlebell', 'trx'];

interface Base {
  id: string;
  name: string;
  muscle: string;
  works: string[];
  pattern: Pattern;
  requires: Equipment[];
  stresses: Zone[];
  target: [number, number];
  restSeconds: number;
  advanced?: boolean;
  media?: string;
}

interface LoadOptions {
  stepKg: number;
  minWeightKg: number;
  start: [beginner: number, intermediate: number];
  maxWeightKg?: number;
}

function loaded(base: Base, { stepKg, minWeightKg, start, maxWeightKg }: LoadOptions): Exercise {
  return {
    ...toExercise(base, 'load'),
    stepKg,
    minWeightKg,
    maxWeightKg,
    startKg: { beginner: start[0], intermediate: start[1] } satisfies Record<Level, number>,
  };
}

function bodyweight(base: Base, measurement: 'reps' | 'time' = 'reps'): Exercise {
  return { ...toExercise(base, measurement), stepKg: 0, minWeightKg: 0, startKg: { beginner: 0, intermediate: 0 } };
}

function toExercise(base: Base, measurement: Exercise['measurement']) {
  const { target, ...rest } = base;
  return { ...rest, measurement, target: { min: target[0], max: target[1] } };
}

/**
 * Ejercicios propios, con datos revisados. Dentro de cada patrón el orden es la preferencia: se elige
 * el primero posible con el equipo del lugar, la experiencia y las molestias del usuario.
 * `works`: músculos que trabaja, el principal primero. `stresses`: zonas que exige (se evita si molestan).
 * `media`: animación equivalente de la colección; sin ella se muestra el ícono del grupo muscular.
 */
const CURATED: Exercise[] = [
  // Empuje horizontal
  loaded(
    { id: 'bench-press', media: 'pectorals/barbell-bench-press', name: 'Press banca con barra', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal'], pattern: 'horizontal-push', requires: ['barbell', 'bench'], stresses: ['shoulder', 'elbow', 'wrist'], target: [8, 10], restSeconds: 120 },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 40] },
  ),
  loaded(
    { id: 'dumbbell-bench-press', media: 'pectorals/dumbbell-bench-press', name: 'Press banca con mancuernas', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal'], pattern: 'horizontal-push', requires: ['dumbbell', 'bench'], stresses: ['shoulder', 'elbow'], target: [8, 12], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [8, 16] },
  ),
  loaded(
    { id: 'machine-chest-press', media: 'pectorals/lever-chest-press', name: 'Press de pecho en máquina', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal'], pattern: 'horizontal-push', requires: ['machine'], stresses: ['elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 5, minWeightKg: 5, start: [20, 40], maxWeightKg: 90 },
  ),
  loaded(
    { id: 'incline-dumbbell-press', media: 'pectorals/dumbbell-incline-bench-press', name: 'Press inclinado con mancuernas', muscle: 'Pecho', works: ['Pectoral superior', 'Hombro frontal', 'Tríceps'], pattern: 'horizontal-push', requires: ['dumbbell', 'bench'], stresses: ['shoulder', 'elbow'], target: [8, 10], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [6, 14] },
  ),
  bodyweight({ id: 'band-chest-press', media: 'pectorals/resistance-band-seated-chest-press', name: 'Press de pecho con banda', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal'], pattern: 'horizontal-push', requires: ['bands'], stresses: ['shoulder'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'push-up', media: 'pectorals/push-up', name: 'Flexiones de brazos', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal', 'Abdomen'], pattern: 'horizontal-push', requires: [], stresses: ['shoulder', 'elbow', 'wrist'], target: [8, 15], restSeconds: 60 }),
  bodyweight({ id: 'incline-push-up', media: 'pectorals/incline-push-up', name: 'Flexiones inclinadas', muscle: 'Pecho', works: ['Pectoral', 'Tríceps', 'Hombro frontal'], pattern: 'horizontal-push', requires: [], stresses: ['wrist'], target: [8, 15], restSeconds: 60 }),

  // Empuje vertical
  loaded(
    { id: 'dumbbell-shoulder-press', media: 'delts/dumbbell-seated-shoulder-press', name: 'Press militar con mancuernas', muscle: 'Hombros', works: ['Hombro frontal y lateral', 'Tríceps', 'Trapecio'], pattern: 'vertical-push', requires: ['dumbbell'], stresses: ['shoulder', 'elbow'], target: [8, 10], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [6, 12] },
  ),
  loaded(
    { id: 'barbell-overhead-press', media: 'delts/barbell-seated-overhead-press', name: 'Press militar con barra', muscle: 'Hombros', works: ['Hombro frontal y lateral', 'Tríceps', 'Trapecio', 'Abdomen'], pattern: 'vertical-push', requires: ['barbell'], stresses: ['shoulder', 'elbow', 'lumbar', 'neck'], target: [6, 8], restSeconds: 120, advanced: true },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 30] },
  ),
  loaded(
    { id: 'machine-shoulder-press', media: 'delts/lever-shoulder-press', name: 'Press de hombros en máquina', muscle: 'Hombros', works: ['Hombro frontal y lateral', 'Tríceps'], pattern: 'vertical-push', requires: ['machine'], stresses: ['shoulder', 'elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 5, minWeightKg: 5, start: [15, 30], maxWeightKg: 70 },
  ),
  loaded(
    { id: 'kettlebell-press', media: 'delts/kettlebell-alternating-press', name: 'Press de hombro con kettlebell', muscle: 'Hombros', works: ['Hombro frontal y lateral', 'Tríceps', 'Abdomen'], pattern: 'vertical-push', requires: ['kettlebell'], stresses: ['shoulder', 'elbow', 'wrist'], target: [8, 10], restSeconds: 90 },
    { stepKg: 4, minWeightKg: 4, start: [8, 12] },
  ),
  bodyweight({ id: 'band-shoulder-press', media: 'delts/band-shoulder-press', name: 'Press de hombros con banda', muscle: 'Hombros', works: ['Hombro frontal y lateral', 'Tríceps'], pattern: 'vertical-push', requires: ['bands'], stresses: ['shoulder'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'pike-push-up', name: 'Flexiones en pica', muscle: 'Hombros', works: ['Hombro frontal', 'Tríceps', 'Pectoral superior'], pattern: 'vertical-push', requires: [], stresses: ['shoulder', 'wrist', 'neck'], target: [6, 12], restSeconds: 75 }),

  // Tirón vertical
  loaded(
    { id: 'lat-pulldown', media: 'lats/cable-pulldown', name: 'Polea al pecho', muscle: 'Espalda', works: ['Dorsal ancho', 'Bíceps', 'Espalda media'], pattern: 'vertical-pull', requires: ['cable'], stresses: ['shoulder', 'elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 5, minWeightKg: 5, start: [20, 40], maxWeightKg: 70 },
  ),
  bodyweight({ id: 'pull-up', media: 'lats/pull-up', name: 'Dominadas', muscle: 'Espalda', works: ['Dorsal ancho', 'Bíceps', 'Espalda media', 'Antebrazo'], pattern: 'vertical-pull', requires: ['pullup-bar'], stresses: ['shoulder', 'elbow', 'wrist'], target: [4, 10], restSeconds: 120 }),
  bodyweight({ id: 'band-assisted-pull-up', media: 'lats/band-assisted-pull-up', name: 'Dominadas asistidas con banda', muscle: 'Espalda', works: ['Dorsal ancho', 'Bíceps', 'Espalda media'], pattern: 'vertical-pull', requires: ['pullup-bar', 'bands'], stresses: ['shoulder', 'elbow'], target: [5, 10], restSeconds: 90 }),
  bodyweight({ id: 'band-pulldown', media: 'lats/band-close-grip-pulldown', name: 'Tirón al pecho con banda', muscle: 'Espalda', works: ['Dorsal ancho', 'Bíceps'], pattern: 'vertical-pull', requires: ['bands'], stresses: ['shoulder'], target: [12, 20], restSeconds: 60 }),

  // Tirón horizontal
  loaded(
    { id: 'seated-cable-row', media: 'upper-back/cable-seated-row', name: 'Remo en polea baja', muscle: 'Espalda', works: ['Espalda media', 'Dorsal ancho', 'Bíceps', 'Hombro posterior'], pattern: 'horizontal-pull', requires: ['cable'], stresses: ['elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 5, minWeightKg: 5, start: [20, 35], maxWeightKg: 90 },
  ),
  loaded(
    { id: 'dumbbell-row', media: 'upper-back/dumbbell-bent-over-row', name: 'Remo con mancuerna', muscle: 'Espalda', works: ['Dorsal ancho', 'Espalda media', 'Bíceps', 'Hombro posterior'], pattern: 'horizontal-pull', requires: ['dumbbell', 'bench'], stresses: ['elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [8, 16] },
  ),
  loaded(
    { id: 'barbell-row', media: 'upper-back/barbell-bent-over-row', name: 'Remo con barra', muscle: 'Espalda', works: ['Espalda media', 'Dorsal ancho', 'Bíceps', 'Zona lumbar'], pattern: 'horizontal-pull', requires: ['barbell'], stresses: ['lumbar', 'elbow', 'upper-back'], target: [8, 10], restSeconds: 90, advanced: true },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 40] },
  ),
  loaded(
    { id: 'kettlebell-row', media: 'upper-back/kettlebell-one-arm-row', name: 'Remo con kettlebell', muscle: 'Espalda', works: ['Dorsal ancho', 'Espalda media', 'Bíceps'], pattern: 'horizontal-pull', requires: ['kettlebell'], stresses: ['lumbar', 'elbow'], target: [10, 12], restSeconds: 90 },
    { stepKg: 4, minWeightKg: 4, start: [8, 16] },
  ),
  bodyweight({ id: 'trx-row', media: 'upper-back/suspended-row', name: 'Remo en TRX', muscle: 'Espalda', works: ['Espalda media', 'Dorsal ancho', 'Bíceps', 'Abdomen'], pattern: 'horizontal-pull', requires: ['trx'], stresses: ['elbow', 'wrist'], target: [8, 15], restSeconds: 75 }),
  bodyweight({ id: 'band-row', media: 'upper-back/resistance-band-seated-straight-back-row', name: 'Remo con banda', muscle: 'Espalda', works: ['Espalda media', 'Dorsal ancho', 'Bíceps'], pattern: 'horizontal-pull', requires: ['bands'], stresses: ['elbow'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'inverted-row', media: 'upper-back/inverted-row-bent-knees', name: 'Remo invertido bajo mesa', muscle: 'Espalda', works: ['Espalda media', 'Dorsal ancho', 'Bíceps'], pattern: 'horizontal-pull', requires: [], stresses: ['shoulder', 'elbow', 'wrist'], target: [6, 12], restSeconds: 75 }),

  // Elevaciones de hombro
  loaded(
    { id: 'lateral-raise', media: 'delts/dumbbell-lateral-raise', name: 'Elevaciones laterales', muscle: 'Hombros', works: ['Hombro lateral', 'Trapecio'], pattern: 'shoulder-raise', requires: ['dumbbell'], stresses: ['shoulder'], target: [12, 15], restSeconds: 60 },
    { stepKg: 1, minWeightKg: 1, start: [3, 6] },
  ),
  // Con tobilleras en la polea baja.
  loaded(
    { id: 'cable-glute-kickback', media: 'glutes/cable-standing-hip-extension', name: 'Patada de glúteo en polea', muscle: 'Femorales y glúteos', works: ['Glúteos', 'Femorales'], pattern: 'hip-isolation', requires: ['cable', 'ankle-straps'], stresses: ['hip', 'lumbar'], target: [12, 15], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [5, 10], maxWeightKg: 40 },
  ),
  loaded(
    { id: 'cable-hip-adduction', media: 'adductors/cable-hip-adduction', name: 'Aducción de cadera en polea', muscle: 'Piernas', works: ['Aductores'], pattern: 'hip-isolation', requires: ['cable', 'ankle-straps'], stresses: ['hip'], target: [12, 15], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [5, 10], maxWeightKg: 40 },
  ),
  loaded(
    { id: 'cable-calf-raise', media: 'calves/cable-standing-calf-raise', name: 'Elevación de talones en polea', muscle: 'Piernas', works: ['Gemelos', 'Sóleo'], pattern: 'calf-raise', requires: ['cable'], stresses: ['ankle'], target: [12, 20], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 5, start: [10, 20], maxWeightKg: 80 },
  ),
  loaded(
    { id: 'cable-lateral-raise', media: 'delts/cable-lateral-raise', name: 'Elevaciones laterales en polea', muscle: 'Hombros', works: ['Hombro lateral', 'Trapecio'], pattern: 'shoulder-raise', requires: ['cable'], stresses: ['shoulder'], target: [12, 15], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [2.5, 5], maxWeightKg: 40 },
  ),
  bodyweight({ id: 'band-lateral-raise', name: 'Elevaciones laterales con banda', muscle: 'Hombros', works: ['Hombro lateral', 'Trapecio'], pattern: 'shoulder-raise', requires: ['bands'], stresses: ['shoulder'], target: [12, 20], restSeconds: 60 }),

  // Sentadilla
  loaded(
    { id: 'leg-press', media: 'glutes/sled-45-leg-press-side-pov', name: 'Prensa de piernas', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Aductores'], pattern: 'squat', requires: ['machine'], stresses: ['knee', 'hip'], target: [10, 12], restSeconds: 120 },
    { stepKg: 5, minWeightKg: 10, start: [40, 60], maxWeightKg: 100 },
  ),
  loaded(
    { id: 'back-squat', media: 'glutes/barbell-full-squat', name: 'Sentadilla con barra', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Aductores', 'Zona lumbar'], pattern: 'squat', requires: ['barbell', 'rack'], stresses: ['knee', 'hip', 'lumbar', 'upper-back'], target: [6, 10], restSeconds: 150, advanced: true },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 50] },
  ),
  loaded(
    { id: 'goblet-squat', media: 'quads/dumbbell-goblet-squat', name: 'Sentadilla goblet', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Abdomen'], pattern: 'squat', requires: ['dumbbell'], stresses: ['knee', 'hip'], target: [10, 12], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [8, 16] },
  ),
  loaded(
    { id: 'kettlebell-goblet-squat', media: 'glutes/kettlebell-goblet-squat', name: 'Sentadilla goblet con kettlebell', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Abdomen'], pattern: 'squat', requires: ['kettlebell'], stresses: ['knee', 'hip'], target: [10, 12], restSeconds: 90 },
    { stepKg: 4, minWeightKg: 4, start: [8, 16] },
  ),
  bodyweight({ id: 'bodyweight-squat', name: 'Sentadilla libre', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos'], pattern: 'squat', requires: [], stresses: ['knee', 'hip'], target: [12, 20], restSeconds: 60 }),

  // Zancada
  loaded(
    { id: 'dumbbell-split-squat', media: 'quads/dumbbell-single-leg-split-squat', name: 'Sentadilla búlgara con mancuernas', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Aductores'], pattern: 'lunge', requires: ['dumbbell', 'bench'], stresses: ['knee', 'hip', 'ankle'], target: [8, 12], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [4, 10] },
  ),
  bodyweight({ id: 'walking-lunge', media: 'glutes/walking-lunge', name: 'Estocadas', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos', 'Femorales'], pattern: 'lunge', requires: [], stresses: ['knee', 'hip', 'ankle'], target: [10, 16], restSeconds: 75 }),
  bodyweight({ id: 'reverse-lunge', name: 'Estocadas hacia atrás', muscle: 'Piernas', works: ['Glúteos', 'Cuádriceps', 'Femorales'], pattern: 'lunge', requires: [], stresses: ['knee', 'hip'], target: [10, 16], restSeconds: 75 }),

  // Extensión de rodilla
  loaded(
    { id: 'leg-extension', media: 'quads/lever-leg-extension', name: 'Sillón de cuádriceps', muscle: 'Piernas', works: ['Cuádriceps'], pattern: 'knee-extension', requires: ['machine'], stresses: ['knee'], target: [12, 15], restSeconds: 75 },
    { stepKg: 5, minWeightKg: 5, start: [15, 30], maxWeightKg: 90 },
  ),
  bodyweight({ id: 'band-leg-extension', media: 'quads/resistance-band-leg-extension', name: 'Extensión de cuádriceps con banda', muscle: 'Piernas', works: ['Cuádriceps'], pattern: 'knee-extension', requires: ['bands'], stresses: ['knee'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'wall-sit', name: 'Sentadilla isométrica en pared', muscle: 'Piernas', works: ['Cuádriceps', 'Glúteos'], pattern: 'knee-extension', requires: [], stresses: ['knee'], target: [20, 60], restSeconds: 60 }, 'time'),

  // Bisagra de cadera
  loaded(
    { id: 'romanian-deadlift', media: 'glutes/dumbbell-romanian-deadlift', name: 'Peso muerto rumano con mancuernas', muscle: 'Femorales y glúteos', works: ['Femorales', 'Glúteos', 'Zona lumbar'], pattern: 'hinge', requires: ['dumbbell'], stresses: ['lumbar', 'hip'], target: [10, 12], restSeconds: 90 },
    { stepKg: 2, minWeightKg: 2, start: [8, 14] },
  ),
  loaded(
    { id: 'barbell-romanian-deadlift', media: 'glutes/barbell-romanian-deadlift', name: 'Peso muerto rumano con barra', muscle: 'Femorales y glúteos', works: ['Femorales', 'Glúteos', 'Zona lumbar', 'Antebrazo'], pattern: 'hinge', requires: ['barbell'], stresses: ['lumbar', 'hip', 'upper-back'], target: [8, 10], restSeconds: 120, advanced: true },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 40] },
  ),
  loaded(
    { id: 'kettlebell-swing', media: 'glutes/kettlebell-swing', name: 'Swing con kettlebell', muscle: 'Femorales y glúteos', works: ['Glúteos', 'Femorales', 'Zona lumbar', 'Abdomen'], pattern: 'hinge', requires: ['kettlebell'], stresses: ['lumbar', 'hip', 'shoulder'], target: [12, 20], restSeconds: 75 },
    { stepKg: 4, minWeightKg: 4, start: [8, 16] },
  ),
  loaded(
    { id: 'hip-thrust', media: 'glutes/barbell-glute-bridge-two-legs-on-bench-male', name: 'Hip thrust con barra', muscle: 'Femorales y glúteos', works: ['Glúteos', 'Femorales'], pattern: 'hinge', requires: ['barbell', 'bench'], stresses: ['hip'], target: [8, 12], restSeconds: 90 },
    { stepKg: 2.5, minWeightKg: 20, start: [20, 40] },
  ),
  bodyweight({ id: 'glute-bridge', media: 'glutes/low-glute-bridge-on-floor', name: 'Puente de glúteos', muscle: 'Femorales y glúteos', works: ['Glúteos', 'Femorales'], pattern: 'hinge', requires: [], stresses: ['hip'], target: [12, 20], restSeconds: 60 }),

  // Flexión de rodilla
  loaded(
    { id: 'leg-curl', media: 'hamstrings/lever-lying-leg-curl', name: 'Curl femoral', muscle: 'Femorales y glúteos', works: ['Femorales', 'Pantorrillas'], pattern: 'knee-flexion', requires: ['machine'], stresses: ['knee'], target: [10, 12], restSeconds: 75 },
    { stepKg: 5, minWeightKg: 5, start: [15, 30], maxWeightKg: 80 },
  ),
  loaded(
    { id: 'dumbbell-leg-curl', media: 'hamstrings/dumbbell-lying-femoral', name: 'Curl femoral con mancuerna', muscle: 'Femorales y glúteos', works: ['Femorales'], pattern: 'knee-flexion', requires: ['dumbbell', 'bench'], stresses: ['knee'], target: [10, 12], restSeconds: 60 },
    { stepKg: 2, minWeightKg: 2, start: [4, 8] },
  ),
  bodyweight({ id: 'band-leg-curl', name: 'Curl femoral con banda', muscle: 'Femorales y glúteos', works: ['Femorales'], pattern: 'knee-flexion', requires: ['bands'], stresses: ['knee'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'sliding-leg-curl', name: 'Curl femoral deslizando', muscle: 'Femorales y glúteos', works: ['Femorales', 'Glúteos'], pattern: 'knee-flexion', requires: [], stresses: ['knee', 'hip'], target: [8, 15], restSeconds: 60 }),

  // Bíceps
  loaded(
    { id: 'biceps-curl', media: 'biceps/dumbbell-biceps-curl', name: 'Curl de bíceps con mancuernas', muscle: 'Brazos', works: ['Bíceps', 'Braquial', 'Antebrazo'], pattern: 'elbow-flexion', requires: ['dumbbell'], stresses: ['elbow', 'wrist'], target: [10, 12], restSeconds: 60 },
    { stepKg: 1, minWeightKg: 1, start: [4, 8] },
  ),
  loaded(
    { id: 'cable-curl', media: 'biceps/cable-curl', name: 'Curl de bíceps en polea', muscle: 'Brazos', works: ['Bíceps', 'Braquial', 'Antebrazo'], pattern: 'elbow-flexion', requires: ['cable'], stresses: ['elbow'], target: [10, 12], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [7.5, 15], maxWeightKg: 50 },
  ),
  loaded(
    { id: 'barbell-curl', media: 'biceps/barbell-curl', name: 'Curl de bíceps con barra', muscle: 'Brazos', works: ['Bíceps', 'Braquial', 'Antebrazo'], pattern: 'elbow-flexion', requires: ['barbell'], stresses: ['elbow', 'wrist'], target: [8, 12], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 10, start: [10, 20] },
  ),
  bodyweight({ id: 'band-curl', media: 'biceps/band-alternating-biceps-curl', name: 'Curl de bíceps con banda', muscle: 'Brazos', works: ['Bíceps', 'Braquial', 'Antebrazo'], pattern: 'elbow-flexion', requires: ['bands'], stresses: ['elbow'], target: [12, 20], restSeconds: 60 }),

  // Tríceps
  loaded(
    { id: 'cable-triceps-pushdown', media: 'triceps/cable-pushdown', name: 'Extensión de tríceps en polea', muscle: 'Brazos', works: ['Tríceps'], pattern: 'elbow-extension', requires: ['cable'], stresses: ['elbow'], target: [10, 12], restSeconds: 60 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [10, 20], maxWeightKg: 60 },
  ),
  loaded(
    { id: 'overhead-dumbbell-extension', media: 'triceps/dumbbell-seated-triceps-extension', name: 'Extensión de tríceps con mancuerna', muscle: 'Brazos', works: ['Tríceps'], pattern: 'elbow-extension', requires: ['dumbbell'], stresses: ['elbow', 'shoulder'], target: [10, 12], restSeconds: 60 },
    { stepKg: 2, minWeightKg: 2, start: [6, 12] },
  ),
  bodyweight({ id: 'band-triceps-extension', name: 'Extensión de tríceps con banda', muscle: 'Brazos', works: ['Tríceps'], pattern: 'elbow-extension', requires: ['bands'], stresses: ['elbow'], target: [12, 20], restSeconds: 60 }),
  bodyweight({ id: 'bench-dip', media: 'triceps/bench-dip-knees-bent', name: 'Fondos en banco', muscle: 'Brazos', works: ['Tríceps', 'Pectoral', 'Hombro frontal'], pattern: 'elbow-extension', requires: ['bench'], stresses: ['shoulder', 'elbow', 'wrist'], target: [8, 15], restSeconds: 60 }),

  // Core: primero los abdominales clásicos, luego las planchas.
  loaded(
    { id: 'cable-kneeling-crunch', media: 'abs/cable-kneeling-crunch', name: 'Abdominales en polea de rodillas', muscle: 'Core', works: ['Abdomen', 'Oblicuos'], pattern: 'core-front', requires: ['cable'], stresses: ['lumbar'], target: [10, 15], restSeconds: 45 },
    { stepKg: 2.5, minWeightKg: 5, start: [15, 25], maxWeightKg: 60 },
  ),
  bodyweight({ id: 'crunch-floor', media: 'abs/crunch-floor', name: 'Abdominales en el suelo', muscle: 'Core', works: ['Abdomen'], pattern: 'core-front', requires: [], stresses: ['neck'], target: [12, 20], restSeconds: 45 }),
  bodyweight({ id: 'reverse-crunch', media: 'abs/reverse-crunch', name: 'Abdominales inversos', muscle: 'Core', works: ['Abdomen', 'Flexores de cadera'], pattern: 'core-front', requires: [], stresses: ['lumbar'], target: [10, 15], restSeconds: 45 }),
  bodyweight({ id: 'hanging-leg-raise', media: 'abs/hanging-leg-raise', name: 'Elevación de piernas colgado', muscle: 'Core', works: ['Abdomen', 'Flexores de cadera', 'Antebrazo'], pattern: 'core-front', requires: ['pullup-bar'], stresses: ['shoulder', 'wrist'], target: [6, 12], restSeconds: 60 }),
  bodyweight({ id: 'front-plank', media: 'abs/weighted-front-plank', name: 'Plancha frontal', muscle: 'Core', works: ['Abdomen', 'Oblicuos', 'Hombros'], pattern: 'core-front', requires: [], stresses: ['shoulder', 'ribs'], target: [20, 60], restSeconds: 45 }, 'time'),
  bodyweight({ id: 'dead-bug', media: 'abs/dead-bug', name: 'Bicho muerto', muscle: 'Core', works: ['Abdomen', 'Oblicuos'], pattern: 'core-front', requires: [], stresses: ['ribs'], target: [8, 16], restSeconds: 45 }),
  loaded(
    { id: 'pallof-press', media: 'abs/band-horizontal-pallof-press', name: 'Press Pallof en polea', muscle: 'Core', works: ['Oblicuos', 'Abdomen'], pattern: 'core-side', requires: ['cable'], stresses: [], target: [10, 15], restSeconds: 45 },
    { stepKg: 2.5, minWeightKg: 2.5, start: [5, 10], maxWeightKg: 40 },
  ),
  bodyweight({ id: 'side-plank', media: 'abs/bodyweight-incline-side-plank', name: 'Plancha lateral', muscle: 'Core', works: ['Oblicuos', 'Abdomen', 'Glúteo medio'], pattern: 'core-side', requires: [], stresses: ['shoulder', 'ribs'], target: [15, 45], restSeconds: 45 }, 'time'),
  bodyweight({ id: 'band-pallof-press', media: 'abs/band-horizontal-pallof-press', name: 'Press Pallof con banda', muscle: 'Core', works: ['Oblicuos', 'Abdomen'], pattern: 'core-side', requires: ['bands'], stresses: [], target: [10, 15], restSeconds: 45 }),
  // Cardio a ritmo moderado: una sola serie por tiempo (en segundos), de 10 a 60 minutos. La máquina no es parte del
  // equipo de casa (`Equipment`): quien la usa la eligió en su plan, así que no exige equipo y se puede hacer en casa.
  bodyweight({ id: 'spin-bike', media: 'cardio/stationary-bike-walk', name: 'Bicicleta de spinning', muscle: 'Cardio', works: ['Corazón y pulmones', 'Cuádriceps', 'Glúteos'], pattern: 'cardio', requires: [], stresses: ['knee'], target: [600, 3600], restSeconds: 60 }, 'time'),
  bodyweight({ id: 'treadmill', media: 'cardio/walking-on-incline-treadmill', name: 'Trotadora', muscle: 'Cardio', works: ['Corazón y pulmones', 'Piernas'], pattern: 'cardio', requires: [], stresses: ['knee', 'ankle'], target: [600, 3600], restSeconds: 60 }, 'time'),
  bodyweight({ id: 'elliptical', media: 'cardio/walk-elliptical-cross-trainer', name: 'Elíptica', muscle: 'Cardio', works: ['Corazón y pulmones', 'Piernas', 'Brazos'], pattern: 'cardio', requires: [], stresses: ['knee'], target: [600, 3600], restSeconds: 60 }, 'time'),
  bodyweight({ id: 'easy-jog', media: 'cardio/run', name: 'Trote suave', muscle: 'Cardio', works: ['Corazón y pulmones', 'Piernas'], pattern: 'cardio', requires: [], stresses: ['knee', 'ankle'], target: [600, 3600], restSeconds: 60 }, 'time'),
];

/**
 * Catálogo completo: los propios primero (los reemplazos automáticos salen solo de ellos) y luego
 * la colección de animaciones, sin repetir los ejercicios que los propios ya representan.
 */
export const CATALOG: Exercise[] = [
  ...CURATED,
  ...libraryExercises(
    LIBRARY_ENTRIES,
    new Set(CURATED.flatMap((exercise) => (exercise.media ? [exercise.media] : []))),
    new Set(CURATED.map((exercise) => exercise.id)),
  ),
];

const BY_ID = new Map(CATALOG.map((exercise) => [exercise.id, exercise]));

export function getExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

/** Ejercicios que se pueden hacer con ese equipo (los de peso corporal siempre). */
export function exercisesForEquipment(equipment: Equipment[]): Exercise[] {
  return CATALOG.filter((exercise) => exercise.requires.every((item) => equipment.includes(item)));
}
