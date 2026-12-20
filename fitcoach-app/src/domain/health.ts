import type { Profile } from './types';

/** Agua diaria recomendada por kilo de peso. */
const WATER_ML_PER_KG = 35;

/** Un vaso de agua: lo que suma responder «Sí» al aviso de agua. */
export const GLASS_ML = 250;

/** Años cumplidos al día `today` («AAAA-MM-DD»). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Gasto del cuerpo en reposo en un día (fórmula de Mifflin-St Jeor). */
export function restingKcal(profile: Profile, today: string): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * ageOn(profile.birthDate, today);
  return Math.round(base + (profile.sex === 'hombre' ? 5 : -161));
}

export function waterGoalMl(profile: Profile): number {
  return Math.round((profile.weightKg * WATER_ML_PER_KG) / 50) * 50;
}
