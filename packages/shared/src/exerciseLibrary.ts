/**
 * Ejercicios de Exercise Gym GIFs DB sumados al catálogo. La colección trae nombre, músculo, equipo
 * y animación; el patrón, las zonas que exige, la medida y las cargas se estiman aquí con reglas fijas.
 * Por eso quedan marcados como `estimated`: el trainer los puede poner en un plan, pero la app no los
 * propone sola como reemplazo. Las zonas se estiman hacia lo prudente (ante la duda, se marca la zona).
 */
import type { Equipment, Exercise, Measurement, Pattern, Zone } from './catalog';

const LIBRARY_MUSCLES = [
  'abs',
  'pectorals',
  'biceps',
  'glutes',
  'delts',
  'triceps',
  'upper-back',
  'lats',
  'calves',
  'quads',
  'forearms',
  'cardio',
  'hamstrings',
  'spine',
  'traps',
  'adductors',
  'serratus-anterior',
  'abductors',
  'levator-scapulae',
] as const;
const LIBRARY_EQUIPMENT = ['bodyweight', 'dumbbell', 'cable', 'barbell', 'lever', 'band', 'smith', 'kettlebell', 'ez-bar', 'sled', 'machine', 'other'] as const;
const LIBRARY_CATEGORIES = ['strength', 'cardio', 'plyometrics', 'stretching'] as const;

type LibraryMuscle = (typeof LIBRARY_MUSCLES)[number];
type LibraryEquipment = (typeof LIBRARY_EQUIPMENT)[number];
type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** Ejercicio tal como viene en la colección (`path` = carpeta del músculo / identificador). */
export interface RawLibraryEntry {
  path: string;
  name: string;
  muscle: string;
  equipment: string;
  category: string;
  secondary: string[];
}

interface LibraryEntry {
  path: string;
  slug: string;
  name: string;
  muscle: LibraryMuscle;
  equipment: LibraryEquipment;
  category: LibraryCategory;
  secondary: LibraryMuscle[];
}

function oneOf<T extends string>(values: readonly T[], value: string, field: string, path: string): T {
  if (!(values as readonly string[]).includes(value)) throw new Error(`Valor desconocido de ${field} en ${path}: ${value}`);
  return value as T;
}

/** Valida los valores de la colección: uno nuevo (al subir de versión) debe agregarse a las reglas de abajo. */
function parseEntry(raw: RawLibraryEntry): LibraryEntry {
  return {
    path: raw.path,
    slug: raw.path.slice(raw.path.indexOf('/') + 1),
    name: raw.name,
    muscle: oneOf(LIBRARY_MUSCLES, raw.muscle, 'músculo', raw.path),
    equipment: oneOf(LIBRARY_EQUIPMENT, raw.equipment, 'equipo', raw.path),
    category: oneOf(LIBRARY_CATEGORIES, raw.category, 'categoría', raw.path),
    secondary: raw.secondary.map((muscle) => oneOf(LIBRARY_MUSCLES, muscle, 'músculo secundario', raw.path)),
  };
}

/** Grupo muscular con los mismos nombres que el catálogo propio. */
const MUSCLE_GROUP: Record<LibraryMuscle, string> = {
  abs: 'Core',
  pectorals: 'Pecho',
  'serratus-anterior': 'Pecho',
  lats: 'Espalda',
  'upper-back': 'Espalda',
  traps: 'Espalda',
  spine: 'Espalda',
  'levator-scapulae': 'Espalda',
  delts: 'Hombros',
  quads: 'Piernas',
  calves: 'Piernas',
  adductors: 'Piernas',
  abductors: 'Piernas',
  glutes: 'Femorales y glúteos',
  hamstrings: 'Femorales y glúteos',
  biceps: 'Brazos',
  triceps: 'Brazos',
  forearms: 'Brazos',
  cardio: 'Cardio',
};

const MUSCLE_LABEL: Record<LibraryMuscle, string> = {
  abs: 'Abdomen',
  pectorals: 'Pectoral',
  'serratus-anterior': 'Serrato',
  lats: 'Dorsal ancho',
  'upper-back': 'Espalda media',
  traps: 'Trapecio',
  spine: 'Zona lumbar',
  'levator-scapulae': 'Elevador de la escápula',
  delts: 'Hombros',
  quads: 'Cuádriceps',
  calves: 'Pantorrillas',
  adductors: 'Aductores',
  abductors: 'Abductores',
  glutes: 'Glúteos',
  hamstrings: 'Femorales',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazo',
  cardio: 'Resistencia cardiovascular',
};

/** Equipo de la colección → equipo que el gimnasio o la casa debe tener. Smith, trineo y «otro» son de gimnasio. */
const EQUIPMENT: Record<LibraryEquipment, Equipment[]> = {
  bodyweight: [],
  dumbbell: ['dumbbell'],
  cable: ['cable'],
  barbell: ['barbell'],
  'ez-bar': ['barbell'],
  lever: ['machine'],
  smith: ['machine'],
  sled: ['machine'],
  machine: ['machine'],
  other: ['machine'],
  band: ['bands'],
  kettlebell: ['kettlebell'],
};

/** Incremento, mínimo, máximo y cargas de referencia (principiante, intermedio) por equipo. */
interface LoadProfile {
  stepKg: number;
  minWeightKg: number;
  maxWeightKg?: number;
  compound: [number, number];
  isolation: [number, number];
}

const LOAD_PROFILES: Partial<Record<LibraryEquipment, LoadProfile>> = {
  barbell: { stepKg: 2.5, minWeightKg: 20, compound: [20, 40], isolation: [20, 25] },
  'ez-bar': { stepKg: 2.5, minWeightKg: 10, compound: [15, 25], isolation: [10, 20] },
  smith: { stepKg: 2.5, minWeightKg: 10, compound: [20, 40], isolation: [10, 20] },
  dumbbell: { stepKg: 2, minWeightKg: 1, compound: [8, 14], isolation: [4, 8] },
  kettlebell: { stepKg: 4, minWeightKg: 4, compound: [8, 16], isolation: [8, 12] },
  cable: { stepKg: 2.5, minWeightKg: 2.5, maxWeightKg: 90, compound: [20, 35], isolation: [5, 12.5] },
  lever: { stepKg: 5, minWeightKg: 5, maxWeightKg: 150, compound: [20, 40], isolation: [15, 30] },
  machine: { stepKg: 5, minWeightKg: 5, maxWeightKg: 150, compound: [20, 40], isolation: [15, 30] },
  other: { stepKg: 5, minWeightKg: 5, maxWeightKg: 150, compound: [20, 40], isolation: [15, 30] },
  sled: { stepKg: 10, minWeightKg: 10, maxWeightKg: 300, compound: [40, 80], isolation: [40, 60] },
};

const COMPOUND_PATTERNS: Pattern[] = ['horizontal-push', 'vertical-push', 'vertical-pull', 'horizontal-pull', 'squat', 'lunge', 'hinge'];

/** Zonas que exige cada patrón, antes de los ajustes por palabras clave. */
const PATTERN_STRESSES: Record<Pattern, Zone[]> = {
  'horizontal-push': ['shoulder', 'elbow', 'wrist'],
  'vertical-push': ['shoulder', 'elbow', 'wrist'],
  'vertical-pull': ['shoulder', 'elbow', 'wrist'],
  'horizontal-pull': ['shoulder', 'elbow'],
  'shoulder-raise': ['shoulder'],
  shrug: ['neck', 'upper-back'],
  squat: ['knee', 'hip'],
  lunge: ['knee', 'hip', 'ankle'],
  'knee-extension': ['knee'],
  hinge: ['lumbar', 'hip'],
  'knee-flexion': ['knee'],
  'calf-raise': ['ankle'],
  'hip-isolation': ['hip'],
  'elbow-flexion': ['elbow', 'wrist'],
  'elbow-extension': ['elbow'],
  forearm: ['wrist', 'elbow'],
  'core-front': ['ribs', 'lumbar'],
  'core-side': ['ribs'],
  cardio: ['knee', 'ankle', 'hip'],
  mobility: [],
};

/** Zona principal de cada músculo, para estiramientos. */
const MUSCLE_ZONE: Record<LibraryMuscle, Zone[]> = {
  abs: ['ribs'],
  pectorals: ['shoulder'],
  'serratus-anterior': ['ribs'],
  lats: ['shoulder'],
  'upper-back': ['upper-back'],
  traps: ['neck'],
  spine: ['lumbar'],
  'levator-scapulae': ['neck'],
  delts: ['shoulder'],
  quads: ['knee'],
  calves: ['ankle'],
  adductors: ['hip'],
  abductors: ['hip'],
  glutes: ['hip'],
  hamstrings: ['hip', 'knee'],
  biceps: ['elbow'],
  triceps: ['elbow'],
  forearms: ['wrist'],
  cardio: [],
};

/** Patrón por palabras del identificador; el orden importa (lo más específico primero). */
const PATTERN_RULES: [RegExp, Pattern][] = [
  [/side-plank|oblique|twist|russian|woodchop|pallof|side-bend|side-crunch/, 'core-side'],
  [/plank|crunch|sit-up|leg-raise|knee-raise|hollow|v-up|dead-bug|rollout|fallout|mountain-climber|flutter|bicycle/, 'core-front'],
  [/calf|heel-raise/, 'calf-raise'],
  [/abduction|adduction|clamshell|fire-hydrant/, 'hip-isolation'],
  [/shrug/, 'shrug'],
  [/wrist|forearm|finger|farmer/, 'forearm'],
  [/leg-extension/, 'knee-extension'],
  [/leg-curl|hamstring-curl|nordic/, 'knee-flexion'],
  [/lunge|split-squat|step-up|bulgarian/, 'lunge'],
  [/squat|leg-press|hack/, 'squat'],
  [/deadlift|good-morning|hip-thrust|bridge|swing|hyperextension|pull-through|kickback-glute|glute-kickback|hip-extension/, 'hinge'],
  [/pulldown|pull-up|chin-up|pullover/, 'vertical-pull'],
  [/upright-row|lateral-raise|front-raise|rear-delt|reverse-fly|rear-fly|y-raise|face-pull/, 'shoulder-raise'],
  [/row/, 'horizontal-pull'],
  [/overhead-press|shoulder-press|military|push-press|arnold|thruster|jerk/, 'vertical-push'],
  [/curl/, 'elbow-flexion'],
  [/pushdown|triceps|tricep|skull|kickback|dip/, 'elbow-extension'],
  [/bench-press|chest-press|push-up|fly|press/, 'horizontal-push'],
];

/** Patrón cuando ninguna palabra clave coincide. */
const MUSCLE_PATTERN: Record<LibraryMuscle, Pattern> = {
  abs: 'core-front',
  pectorals: 'horizontal-push',
  'serratus-anterior': 'horizontal-push',
  lats: 'vertical-pull',
  'upper-back': 'horizontal-pull',
  traps: 'shrug',
  spine: 'hinge',
  'levator-scapulae': 'shrug',
  delts: 'shoulder-raise',
  quads: 'squat',
  calves: 'calf-raise',
  adductors: 'hip-isolation',
  abductors: 'hip-isolation',
  glutes: 'hinge',
  hamstrings: 'hinge',
  biceps: 'elbow-flexion',
  triceps: 'elbow-extension',
  forearms: 'forearm',
  cardio: 'cardio',
};

/** Zonas que se suman por palabras del identificador. */
const STRESS_RULES: [RegExp, Zone[]][] = [
  [/jump|hop|burpee|skip|sprint|run|bound/, ['knee', 'ankle']],
  [/overhead|military|push-press|jerk|snatch|thruster/, ['shoulder', 'lumbar']],
  [/hanging|pull-up|chin-up/, ['shoulder', 'wrist']],
  [/plank|push-up|mountain-climber|burpee|handstand|planche/, ['shoulder', 'wrist']],
  [/bent-over|good-morning|deadlift|clean|snatch/, ['lumbar']],
  [/neck/, ['neck']],
  [/sit-up|crunch|v-up/, ['neck']],
];

const HOLD = /plank|hold|isometric|wall-sit|static|hang$|dead-hang|l-sit|planche/;

function estimatePattern(entry: LibraryEntry, slug: string): Pattern {
  if (entry.category === 'stretching') return 'mobility';
  if (entry.category === 'cardio' || entry.muscle === 'cardio') return 'cardio';
  return PATTERN_RULES.find(([words]) => words.test(slug))?.[1] ?? MUSCLE_PATTERN[entry.muscle];
}

function estimateRequires(entry: LibraryEntry, slug: string, pattern: Pattern): Equipment[] {
  const requires = new Set(EQUIPMENT[entry.equipment]);
  if (/bench|incline|decline/.test(slug) && !requires.has('machine')) requires.add('bench');
  if (/hanging|pull-up|chin-up|muscle-up/.test(slug) && entry.equipment === 'bodyweight') requires.add('pullup-bar');
  if (/suspended|suspension|trx/.test(slug)) requires.add('trx');
  if (entry.equipment === 'barbell' && (pattern === 'squat' || /rack/.test(slug))) requires.add('rack');
  return [...requires];
}

function estimateStresses(entry: LibraryEntry, slug: string, pattern: Pattern): Zone[] {
  const zones = new Set(pattern === 'mobility' ? MUSCLE_ZONE[entry.muscle] : PATTERN_STRESSES[pattern]);
  for (const [words, extra] of STRESS_RULES) if (words.test(slug)) extra.forEach((zone) => zones.add(zone));
  if (entry.equipment === 'barbell' && (pattern === 'squat' || pattern === 'hinge' || pattern === 'horizontal-pull')) {
    zones.add('lumbar');
    zones.add('upper-back');
  }
  if (entry.category === 'plyometrics') {
    zones.add('knee');
    zones.add('ankle');
  }
  return [...zones];
}

function estimateMeasurement(entry: LibraryEntry, slug: string): Measurement {
  if (entry.category === 'stretching' || entry.category === 'cardio' || HOLD.test(slug)) return 'time';
  return LOAD_PROFILES[entry.equipment] ? 'load' : 'reps';
}

/** Rango de repeticiones o segundos y descanso, según la medida y si el ejercicio es compuesto. */
function estimateDose(entry: LibraryEntry, measurement: Measurement, compound: boolean): { target: [number, number]; restSeconds: number } {
  if (measurement === 'time') {
    if (entry.category === 'stretching') return { target: [20, 40], restSeconds: 30 };
    if (entry.category === 'cardio') return { target: [30, 60], restSeconds: 45 };
    return { target: [20, 45], restSeconds: 45 };
  }
  if (measurement === 'reps') return { target: compound ? [8, 15] : [10, 20], restSeconds: 60 };
  return compound ? { target: [8, 12], restSeconds: 90 } : { target: [10, 15], restSeconds: 60 };
}

function toExercise(entry: LibraryEntry): Exercise {
  const { slug } = entry;
  const pattern = estimatePattern(entry, slug);
  const measurement = estimateMeasurement(entry, slug);
  const compound = COMPOUND_PATTERNS.includes(pattern);
  const { target, restSeconds } = estimateDose(entry, measurement, compound);
  const profile = measurement === 'load' ? LOAD_PROFILES[entry.equipment] : undefined;
  const start = profile ? (compound ? profile.compound : profile.isolation) : [0, 0];

  return {
    id: slug,
    name: entry.name,
    muscle: MUSCLE_GROUP[entry.muscle],
    works: [...new Set([entry.muscle, ...entry.secondary].map((muscle) => MUSCLE_LABEL[muscle]))],
    pattern,
    requires: estimateRequires(entry, slug, pattern),
    stresses: estimateStresses(entry, slug, pattern),
    estimated: true,
    media: entry.path,
    measurement,
    stepKg: profile?.stepKg ?? 0,
    minWeightKg: profile?.minWeightKg ?? 0,
    maxWeightKg: profile?.maxWeightKg,
    startKg: { beginner: start[0], intermediate: start[1] },
    target: { min: target[0], max: target[1] },
    restSeconds,
  };
}

/** Ejercicios de la colección, sin los que ya representa un ejercicio propio del catálogo (`usedPaths`). */
export function libraryExercises(entries: RawLibraryEntry[], usedPaths: Set<string>, usedIds: Set<string>): Exercise[] {
  return entries
    .map(parseEntry)
    .filter((entry) => !usedPaths.has(entry.path) && !usedIds.has(entry.slug))
    .map(toExercise);
}
