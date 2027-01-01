import type { TrainingSetup } from '@fitcore/training/domain/types';
import { describe, expect, it } from 'vitest';
import type { FoodEntry, MealLog } from './meals';
import { DEFAULT_REMINDERS, plannedReminders, withReminderDefaults, type ReminderSettings } from './reminders';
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
/** Una rutina el lunes. */
const setup: TrainingSetup = {
  plans: [{ place: 'gimnasio', routines: [{ id: 1, name: 'Superior', days: [1], exercises: [] }] }],
  careZones: [],
  homeEquipment: [],
  daysPerWeek: 1,
};
/** Lunes 28 de diciembre de 2026 a las 6:00. */
const now = new Date(2026, 11, 28, 6).getTime();
const settings: ReminderSettings = { ...DEFAULT_REMINDERS, water: false, trainingTime: '19:30' };

function remind(overrides: Partial<ReminderSettings> = {}, meals: MealLog = {}) {
  return plannedReminders({ profile, setup, history: [], moved: [], water: {}, meals, checks: [], settings: { ...settings, ...overrides }, now });
}
const time = (date: Date) => `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;

describe('plannedReminders', () => {
  it('avisa del entrenamiento 10 minutos antes de la hora elegida', () => {
    const training = remind().find(({ opens }) => opens === 'home');
    expect(training && time(training.at)).toBe('19:20');
    expect(training?.body).toContain('Recuerda que tu entrenamiento de hoy comienza a las 19:30');
  });

  it('avisa de cada comida 10 minutos antes de su hora, cada día', () => {
    const today = remind().filter(({ opens, at }) => opens === 'meals' && at.getDate() === 28);
    expect(today.map(({ title, at }) => `${title} · aviso ${time(at)}`)).toEqual([
      'Tu desayuno es a las 09:30 · aviso 9:20',
      'Tu almuerzo es a las 14:30 · aviso 14:20',
      'Tu once es a las 18:00 · aviso 17:50',
      'Tu cena es a las 22:00 · aviso 21:50',
    ]);
  });

  it('no avisa de una comida ya anotada hoy, pero sí los días siguientes', () => {
    const entry = { id: 'a', at: 0, meal: 'desayuno' } as unknown as FoodEntry;
    const reminders = remind({}, { '2026-12-28': [entry] }).filter(({ title }) => title.startsWith('Tu desayuno'));
    expect(reminders.map(({ at }) => at.getDate())).not.toContain(28);
    expect(reminders.map(({ at }) => at.getDate())).toContain(29);
  });

  it('sin avisos de comidas no pregunta por ninguna', () => {
    expect(remind({ meals: false }).some(({ opens }) => opens === 'meals')).toBe(false);
  });
});

describe('withReminderDefaults', () => {
  it('completa lo guardado antes de que existieran los horarios y las comidas', () => {
    expect(withReminderDefaults({ training: false, water: true })).toEqual({ ...DEFAULT_REMINDERS, training: false });
  });

  it('respeta la hora elegida y completa las de las demás comidas', () => {
    const merged = withReminderDefaults({ mealTimes: { cena: '21:00' } as ReminderSettings['mealTimes'] });
    expect(merged.mealTimes).toEqual({ ...DEFAULT_REMINDERS.mealTimes, cena: '21:00' });
  });
});
