import type { DayFocus, Practice, Profile, TrainingDay, Weekday } from './types';
/** Campos que se agregaron al perfil después: pueden faltar en lo guardado por versiones anteriores. */
type AddedFields = 'training' | 'experience' | 'cardioMachine' | 'cardioOrder';
/** Antes de elegir qué trabajar cada día, los días eran solo los números de la semana. */
type StoredPractice = Omit<Practice, 'days'> & { days: Practice['days'] | Weekday[] };
export type StoredProfile = Omit<Profile, AddedFields | 'practices'> & Partial<Pick<Profile, AddedFields>> & { practices: StoredPractice[] };

/**
 * Lo que la app repartía sola según los días de la semana: hasta 3, cuerpo completo; con 4, torso y pierna; con 5 o
 * más, empuje, tirón y pierna (empuje y tirón son la parte superior).
 */
function previousSplit(dayCount: number): DayFocus[] {
  if (dayCount <= 3) return ['completo'];
  if (dayCount === 4) return ['superior', 'inferior'];
  return ['superior', 'superior', 'inferior'];
}

function hasFocus(days: StoredPractice['days']): days is TrainingDay[] {
  return days.every((day) => typeof day === 'object');
}

function migratePractice(stored: StoredPractice): Practice {
  const { days } = stored;
  if (hasFocus(days)) return { ...stored, days };
  const split = previousSplit(days.length);
  return { ...stored, days: days.map((day, index) => ({ day, focus: split[index % split.length] })) };
}

/**
 * Los perfiles anteriores entrenaban solo pesas, con el peso de principiante y las series del objetivo (lo mismo que
 * «retomando»), y cada día con lo que la app repartía: se completan así, sin cambiar su plan.
 */
export function migrateProfile(stored: StoredProfile): Profile {
  return {
    ...stored,
    practices: stored.practices.map(migratePractice),
    training: stored.training ?? 'pesas',
    experience: stored.experience ?? 'retomando',
    cardioMachine: stored.cardioMachine ?? 'bici',
    cardioOrder: stored.cardioOrder ?? 'antes',
  };
}
