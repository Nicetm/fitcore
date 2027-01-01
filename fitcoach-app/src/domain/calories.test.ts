import type { Session } from '@fitcore/training/domain/types';
import { describe, expect, it } from 'vitest';
import { sessionKcal } from './calories';

const HOUR_MS = 3_600_000;

/** Una sesión terminada de `hours` horas, con las series de cardio que se indiquen (segundos hechos en bici). */
function session(placeId: 'gimnasio' | 'casa', hours: number, spinSeconds?: number): Session {
  const exercises =
    spinSeconds === undefined
      ? []
      : [{ exercise: { id: 'spin-bike' }, sets: [{ done: true, value: spinSeconds }] }];
  return { placeId, startedAt: 0, finishedAt: hours * HOUR_MS, exercises } as unknown as Session;
}

describe('sessionKcal', () => {
  it('suma solo lo que pasa del reposo: (MET − 1) × peso × horas', () => {
    expect(sessionKcal(session('gimnasio', 1), HOUR_MS, 80)).toBe(320);
    expect(sessionKcal(session('casa', 1), HOUR_MS, 80)).toBe(224);
  });

  it('cuenta el cardio con el MET de su máquina y el resto como pesas', () => {
    // Media hora de bici (6,8 − 1) y media hora de pesas (5 − 1): 232 + 160.
    expect(sessionKcal(session('gimnasio', 1, 1800), HOUR_MS, 80)).toBe(392);
  });

  it('una sesión sin tiempo no suma nada', () => {
    expect(sessionKcal(session('gimnasio', 0), 0, 80)).toBe(0);
  });
});
