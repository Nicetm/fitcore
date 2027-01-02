import { describe, expect, it } from 'vitest';
import { estimateMinutes, type ExerciseLoad } from './routine';
import type { Exercise } from './types';

/** Un ejercicio por repeticiones con `rest` segundos de descanso. */
function load(rest: number, sets = 3): ExerciseLoad {
  return { exercise: { measurement: 'load', restSeconds: rest } as unknown as Exercise, sets };
}

describe('estimateMinutes', () => {
  it('suma las series con su descanso, el calentamiento y el paso entre ejercicios', () => {
    // El Inferior B de un plan de 8 ejercicios: 24 series de 45 s más su descanso (45 min), más 5 min de calentamiento y
    // 8 min entre ejercicios: 58,75 min, que se redondea a 60.
    const rests = [90, 90, 90, 60, 60, 60, 60, 45];
    expect(estimateMinutes(rests.map((rest) => load(rest)))).toBe(60);
  });

  it('una sesión corta también lleva el calentamiento', () => {
    // 1 ejercicio de 3 series con 60 s de descanso: 5 min de series + 5 de calentamiento + 1 de paso = 11 min → 10.
    expect(estimateMinutes([load(60)])).toBe(10);
  });

  it('sin ejercicios, el mínimo', () => {
    expect(estimateMinutes([])).toBe(5);
  });
});
