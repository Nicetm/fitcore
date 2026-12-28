import type { DayFocus, Practice, Profile, TrainingDay, Weekday } from './types';
/** Campos que se agregaron al perfil después: pueden faltar en lo guardado por versiones anteriores. */
type AddedFields = 'lastName' | 'nickname' | 'usualActivity' | 'training' | 'experience' | 'cardioMachine' | 'cardioOrder';
/**
 * Días como se guardaron: solo el número de la semana (antes de elegir qué trabajar), con un solo foco (antes de
 * poder combinarlos) o como ahora.
 */
type StoredDay = Weekday | { day: Weekday; focus: DayFocus } | TrainingDay;
type StoredPractice = Omit<Practice, 'days'> & { days: StoredDay[] };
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

function migratePractice(stored: StoredPractice): Practice {
  const split = previousSplit(stored.days.length);
  const days = stored.days.map((day, index): TrainingDay => {
    if (typeof day === 'number') return { day, focuses: [split[index % split.length]] };
    return 'focuses' in day ? day : { day: day.day, focuses: [day.focus] };
  });
  return { ...stored, days };
}

/** Nombre y apellido, para mostrarlo en Perfil. */
export function fullName(profile: Pick<Profile, 'name' | 'lastName'>): string {
  return [profile.name, profile.lastName].filter(Boolean).join(' ');
}

/** Cómo lo saluda y lo nombra el coach: su apodo, o su nombre si no eligió uno. */
export function callName(profile: Pick<Profile, 'name' | 'nickname'>): string {
  return profile.nickname || profile.name;
}

/**
 * Los perfiles anteriores entrenaban solo pesas, con el peso de principiante y las series del objetivo (lo mismo que
 * «retomando»), y cada día con lo que la app repartía: se completan así, sin cambiar su plan.
 */
export function migrateProfile(stored: StoredProfile): Profile {
  return {
    ...stored,
    practices: stored.practices.map(migratePractice),
    lastName: stored.lastName ?? '',
    nickname: stored.nickname ?? '',
    // Antes el gasto del día era solo el de reposo: «sentado» es lo más cercano.
    usualActivity: stored.usualActivity ?? 'sentado',
    training: stored.training ?? 'pesas',
    experience: stored.experience ?? 'retomando',
    cardioMachine: stored.cardioMachine ?? 'bici',
    cardioOrder: stored.cardioOrder ?? 'antes',
  };
}
