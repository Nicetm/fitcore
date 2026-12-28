import { describe, expect, it } from 'vitest';
import { ageOn, restingKcal, waterGoalMl } from './health';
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

describe('ageOn', () => {
  it('cuenta el cumpleaños del año solo desde ese día', () => {
    expect(ageOn('1982-04-05', '2026-04-04')).toBe(43);
    expect(ageOn('1982-04-05', '2026-04-05')).toBe(44);
  });
});

describe('restingKcal (Mifflin-St Jeor)', () => {
  it('hombre: 10 × peso + 6,25 × altura − 5 × edad + 5', () => {
    expect(restingKcal(profile, '2026-12-27')).toBe(Math.round(10 * 80 + 6.25 * 176 - 5 * 44 + 5));
  });

  it('mujer: lo mismo − 161', () => {
    expect(restingKcal({ ...profile, sex: 'mujer' }, '2026-12-27')).toBe(Math.round(10 * 80 + 6.25 * 176 - 5 * 44 - 161));
  });
});

describe('waterGoalMl', () => {
  it('35 ml por kilo, redondeado a 50 ml', () => {
    expect(waterGoalMl(profile)).toBe(2800);
    expect(waterGoalMl({ ...profile, weightKg: 78 })).toBe(2750);
  });
});
