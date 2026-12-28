import { describe, expect, it } from 'vitest';
import { activityOn, dailyTarget, dayKcal, describeTarget, weekWarning } from './energy';
import { restingKcal } from './health';
import type { FoodEntry, MealLog } from './meals';
import type { Profile } from './types';

const profile: Profile = {
  name: 'Pablo',
  lastName: 'Pérez',
  nickname: '',
  sex: 'hombre',
  birthDate: '1982-04-05',
  weightKg: 80,
  heightCm: 176,
  usualActivity: 'sentado',
  goal: 'ganar_musculo',
  training: 'pesas',
  experience: 'retomando',
  cardioMachine: 'bici',
  cardioOrder: 'antes',
  practices: [],
  homeEquipment: [],
  careZones: [],
  acceptedHealthNoticeAt: 0,
};
const today = '2026-12-27';

/** Un día con un solo alimento de `kcal` calorías (100 g de algo con esas calorías cada 100 g). */
function ate(kcal: number): FoodEntry[] {
  return [{ id: 'x', at: 0, meal: 'almuerzo', food: { id: 'f', name: 'Comida', kcal, protein: 0, unit: 'g', amount: 100, portion: '100 g' }, amount: 100 }];
}

/** Los `days` días anteriores a hoy con `kcal` comidas cada uno. */
function week(kcal: number, days = 7): MealLog {
  return Object.fromEntries(Array.from({ length: days }, (_, index) => [`2026-12-${String(26 - index).padStart(2, '0')}`, ate(kcal)]));
}

describe('activityOn', () => {
  it('usa lo elegido ese día y, si no, el día más común', () => {
    expect(activityOn(profile, { [today]: 'activo' }, today)).toBe('activo');
    expect(activityOn(profile, { [today]: 'activo' }, '2026-12-26')).toBe('sentado');
  });
});

describe('dayKcal', () => {
  it('multiplica el reposo según cómo fue el día', () => {
    const resting = restingKcal(profile, today);
    expect(dayKcal(profile, today, 'sentado')).toBe(Math.round(resting * 1.2));
    expect(dayKcal(profile, today, 'algo')).toBe(Math.round(resting * 1.375));
    expect(dayKcal(profile, today, 'activo')).toBe(Math.round(resting * 1.55));
  });
});

describe('dailyTarget', () => {
  it('suma 300 kcal para ganar músculo, resta 400 para bajar grasa y pide 1,6 g de proteína por kilo', () => {
    expect(dailyTarget(profile, 2000)).toEqual({ kcal: 2300, protein: 128 });
    expect(dailyTarget({ ...profile, goal: 'bajar_grasa' }, 2000)).toEqual({ kcal: 1600, protein: 128 });
    expect(dailyTarget({ ...profile, goal: 'salud' }, 2000)).toEqual({ kcal: 2000, protein: 128 });
  });

  it('explica cómo se arma', () => {
    expect(describeTarget('ganar_musculo')).toBe('lo que gastas + 300 kcal y 1,6 g de proteína por kilo');
    expect(describeTarget('bajar_grasa')).toBe('lo que gastas − 400 kcal y 1,6 g de proteína por kilo');
  });
});

describe('weekWarning', () => {
  const base = { profile, activity: {}, history: [], checks: [], today };

  it('avisa si para ganar músculo se come menos de lo que se gasta', () => {
    expect(weekWarning({ ...base, meals: week(1200) })).toMatch(/^Esta semana comiste en promedio \d.* kcal menos de lo que gastas/);
  });

  it('no avisa con pocos días anotados ni comiendo lo suficiente', () => {
    expect(weekWarning({ ...base, meals: week(1200, 3) })).toBeUndefined();
    expect(weekWarning({ ...base, meals: week(3000) })).toBeUndefined();
  });

  it('avisa si para ganar músculo bajó de peso entre los dos últimos controles', () => {
    const checks = [
      { at: 1, weightKg: 78 },
      { at: 2, weightKg: 77.5 },
    ];
    expect(weekWarning({ ...base, meals: {}, checks })).toMatch(/^Bajaste de peso/);
  });

  it('con cardio sugiere acortarlo', () => {
    expect(weekWarning({ ...base, profile: { ...profile, training: 'ambos' }, meals: week(1200) })).toMatch(/acortar el cardio/);
  });

  it('para bajar grasa avisa si se come más de lo que se gasta', () => {
    expect(weekWarning({ ...base, profile: { ...profile, goal: 'bajar_grasa' }, meals: week(4000) })).toMatch(/más de lo que gastas: así es difícil bajar grasa/);
  });
});
