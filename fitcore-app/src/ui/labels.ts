import type { ReplaceReason } from '../domain/adaptation';
import { SESSION_MINUTES } from '../domain/profile';
import type { ProgressionReason } from '../domain/progression';
import type { Energy, Equipment, Experience, Goal, PlaceKind, SessionMinutes, Severity, Zone } from '../domain/types';

export const GOAL_OPTIONS: { value: Goal; label: string; detail: string }[] = [
  { value: 'muscle', label: 'Ganar músculo', detail: 'Más fuerza y volumen' },
  { value: 'fat-loss', label: 'Bajar grasa', detail: 'Más repeticiones, menos descanso' },
  { value: 'recomp', label: 'Recomposición', detail: 'Bajar grasa y ganar músculo' },
];

export const EXPERIENCE_OPTIONS: { value: Experience; label: string; detail: string }[] = [
  { value: 'none', label: 'Nunca', detail: 'Cargas suaves, ejercicios simples y más descanso' },
  { value: 'under-year', label: 'Menos de 1 año', detail: 'Conozco los ejercicios básicos' },
  { value: 'over-year', label: 'Más de 1 año', detail: 'Entreno con pesas regularmente' },
];

export const DAYS_OPTIONS = [2, 3, 4, 5, 6];

export const MINUTES_OPTIONS: { value: SessionMinutes; label: string }[] = SESSION_MINUTES.map((minutes) => ({
  value: minutes,
  label: `${minutes} min`,
}));


export const PLACE_KIND_OPTIONS: { value: PlaceKind; label: string }[] = [
  { value: 'gym', label: 'Gimnasio' },
  { value: 'home', label: 'Casa' },
  { value: 'outdoor', label: 'Al aire libre' },
];

export const PLACE_KIND_LABELS: Record<PlaceKind, string> = { gym: 'Gimnasio', home: 'Casa', outdoor: 'Al aire libre' };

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
};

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

export const SEVERITY_OPTIONS: { value: Severity; label: string; detail: string }[] = [
  { value: 'mild', label: 'Leve', detail: 'Molesta pero puedo seguir' },
  { value: 'strong', label: 'Fuerte', detail: 'Duele al hacerlo' },
];

export const ENERGY_OPTIONS: { value: Energy; label: string }[] = [
  { value: 'low', label: 'Baja' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Alta' },
];

/** Completa la frase «Elegido en vez de X porque …». */
export const REASON_TEXT: Record<ReplaceReason, (zones: string) => string> = {
  equipment: () => 'no tienes el equipo necesario en este lugar',
  experience: () => 'requiere más experiencia con pesas',
  'care-zone': (zones) => `carga una zona que cuidas (${zones})`,
  pain: (zones) => `hoy te molesta ${zones}`,
  excluded: () => 'pediste no recomendarlo más',
  choice: () => 'lo cambiaste por este',
};

export const PROGRESSION_TEXT: Record<ProgressionReason, string> = {
  'very-easy': 'marcaste «Muy fácil»',
  easy: 'marcaste «Fácil»',
  moderate: 'marcaste «Justo»',
  failure: 'llegaste al fallo',
  missed: 'marcaste «No llegué»',
  'reached-top': 'llegaste al máximo de repeticiones con margen',
  'at-max-weight': 'estás en el peso máximo',
  incomplete: 'no completaste todas las series',
  'reduced-today': 'la sesión fue más suave por molestia o energía',
};
