import { describe, expect, it } from 'vitest';
import { isStaleUnstarted } from './session';
import type { Session } from './types';

/** Una sesión empezada el 26 de diciembre con `doneSets` series hechas de 3. */
function session(doneSets: number, finishedAt?: number): Session {
  const sets = Array.from({ length: 3 }, (_, index) => ({ done: index < doneSets }));
  return { startedAt: new Date(2026, 11, 26, 12).getTime(), finishedAt, exercises: [{ sets }] } as unknown as Session;
}

const sameDay = new Date(2026, 11, 26, 20).getTime();
const nextDay = new Date(2026, 11, 27, 9).getTime();

describe('isStaleUnstarted', () => {
  it('es una sesión de un día anterior sin ninguna serie hecha', () => {
    expect(isStaleUnstarted(session(0), nextDay)).toBe(true);
  });

  it('no lo es el mismo día en que empezó', () => {
    expect(isStaleUnstarted(session(0), sameDay)).toBe(false);
  });

  it('no lo es si ya se hizo alguna serie, aunque sea de otro día', () => {
    expect(isStaleUnstarted(session(1), nextDay)).toBe(false);
  });

  it('no lo es si ya se terminó', () => {
    expect(isStaleUnstarted(session(0, sameDay), nextDay)).toBe(false);
  });
});
