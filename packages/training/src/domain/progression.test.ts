import { getExercise, type Exercise } from '@fitcore/shared/catalog';
import { describe, expect, it } from 'vitest';
import { nextPrescription } from './progression';
import type { Feedback, SessionExercise } from './types';

/** Press banca con barra del catálogo: carga, rango 6–10, sube de a 2,5 kg. */
const bench = getExercise('bench-press') as Exercise;

function performed(exercise: Exercise, sets: { weightKg: number; value: number; done?: boolean }[], feedback?: Feedback): SessionExercise {
  return {
    slotId: 'a',
    exercise,
    feedback,
    sets: sets.map((set, index) => ({ id: String(index), weightKg: set.weightKg, value: set.value, done: set.done ?? true })),
  };
}

describe('nextPrescription (doble progresión por repeticiones en reserva)', () => {
  const { min, max } = bench.target;

  it('con «Justo» dentro del rango repite la carga', () => {
    const item = performed(bench, [{ weightKg: 40, value: min }, { weightKg: 40, value: min }], 'moderate');
    expect(nextPrescription(item, 'moderate')).toEqual({ weightKg: 40, value: min });
  });

  it('con «Fácil» suma una repetición', () => {
    const item = performed(bench, [{ weightKg: 40, value: min }], 'easy');
    expect(nextPrescription(item, 'easy')).toEqual({ weightKg: 40, value: min + 1 });
  });

  it('con «Muy fácil» sube el peso y vuelve al mínimo del rango', () => {
    const item = performed(bench, [{ weightKg: 40, value: min }], 'very-easy');
    expect(nextPrescription(item, 'very-easy')).toEqual({ weightKg: 40 + bench.stepKg, value: min });
  });

  it('en el tope del rango con reserva sube el peso', () => {
    const item = performed(bench, [{ weightKg: 40, value: max }], 'moderate');
    expect(nextPrescription(item, 'moderate')).toEqual({ weightKg: 40 + bench.stepKg, value: min });
  });

  it('al fallo en el tope no sube el peso', () => {
    const item = performed(bench, [{ weightKg: 40, value: max }], 'failure');
    expect(nextPrescription(item, 'failure')).toEqual({ weightKg: 40, value: max });
  });

  it('con «No llegué» en el mínimo baja el peso', () => {
    const item = performed(bench, [{ weightKg: 40, value: min }], 'missed');
    expect(nextPrescription(item, 'missed')).toEqual({ weightKg: 40 - bench.stepKg, value: min });
  });

  it('sin completar todas las series mantiene la carga', () => {
    const item = performed(bench, [{ weightKg: 40, value: min }, { weightKg: 40, value: min, done: false }], 'very-easy');
    expect(nextPrescription(item, 'very-easy')).toEqual({ weightKg: 40, value: min });
  });

  it('un ejercicio aliviado hoy vuelve a lo planificado', () => {
    const item = { ...performed(bench, [{ weightKg: 30, value: min }], 'easy'), normal: { weightKg: 40, value: min } };
    expect(nextPrescription(item, 'easy')).toEqual({ weightKg: 40, value: min });
  });

  it('sin series hechas no hay prescripción', () => {
    expect(nextPrescription(performed(bench, [{ weightKg: 40, value: min, done: false }]), undefined)).toBeUndefined();
  });
});
