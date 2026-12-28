import { describe, expect, it } from 'vitest';
import { buildSetup, focusesName } from './plan';
import { migrateProfile, type StoredProfile } from './profile';
import type { Profile } from './types';

const profile: Profile = {
  name: 'Pablo',
  lastName: 'Pérez',
  nickname: '',
  sex: 'hombre',
  birthDate: '1982-04-05',
  weightKg: 79,
  heightCm: 176,
  usualActivity: 'sentado',
  goal: 'ganar_musculo',
  training: 'pesas',
  experience: 'retomando',
  cardioMachine: 'bici',
  cardioOrder: 'antes',
  homeEquipment: ['dumbbell', 'barbell', 'bench', 'rack', 'pullup-bar', 'bands', 'cable', 'ankle-straps'],
  careZones: [],
  acceptedHealthNoticeAt: 0,
  practices: [
    {
      place: 'casa',
      days: [
        { day: 1, focuses: ['completo'] },
        { day: 2, focuses: ['inferior'] },
        { day: 3, focuses: ['superior', 'cardio'] },
        { day: 4, focuses: ['cardio'] },
        { day: 5, focuses: ['completo'] },
      ],
    },
  ],
};

const routines = () => buildSetup(profile).plans[0].routines;
const ids = (index: number) => routines()[index].exercises.map((item) => item.exercise.id);

describe('buildSetup: qué se trabaja cada día', () => {
  it('nombra cada día por lo que trabaja y diferencia los que se repiten', () => {
    expect(routines().map((routine) => routine.name)).toEqual(['Cuerpo completo A', 'Inferior', 'Superior y cardio', 'Cardio', 'Cuerpo completo B']);
  });

  it('un día de cardio solo trae la máquina elegida', () => {
    expect(ids(3)).toEqual(['spin-bike']);
  });

  it('superior trae flexiones y dominadas además del press y el jalón, y cardio al pedirlo', () => {
    expect(ids(2)).toEqual(expect.arrayContaining(['push-up', 'pull-up', 'spin-bike']));
  });

  it('los días repetidos usan ejercicios distintos', () => {
    expect(ids(0)).not.toEqual(ids(4));
  });

  it('no propone ejercicios que exigen una zona a cuidar', () => {
    const careful = buildSetup({ ...profile, careZones: ['knee'] }).plans[0].routines;
    const exercises = careful.flatMap((routine) => routine.exercises.map((item) => item.exercise));
    expect(exercises.every((exercise) => !exercise.stresses.includes('knee'))).toBe(true);
  });
});

describe('focusesName', () => {
  it('une las opciones con coma e «y»', () => {
    expect(focusesName(['superior'])).toBe('Superior');
    expect(focusesName(['superior', 'inferior', 'cardio'])).toBe('Superior, inferior y cardio');
  });
});

describe('migrateProfile', () => {
  it('reparte los días de los perfiles anteriores como lo hacía la app', () => {
    const stored = { ...profile, practices: [{ place: 'gimnasio', days: [1, 2, 4, 5] }] } as unknown as StoredProfile;
    expect(migrateProfile(stored).practices[0].days.map((day) => day.focuses[0])).toEqual(['superior', 'inferior', 'superior', 'inferior']);
  });

  it('convierte el foco único anterior en una lista', () => {
    const stored = { ...profile, practices: [{ place: 'casa', days: [{ day: 3, focus: 'cardio' }] }] } as unknown as StoredProfile;
    expect(migrateProfile(stored).practices[0].days).toEqual([{ day: 3, focuses: ['cardio'] }]);
  });
});
