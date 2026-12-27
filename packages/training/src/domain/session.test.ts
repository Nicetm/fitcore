import { describe, expect, it } from 'vitest';
import { countSets, sessionReducer } from './session';
import type { Session } from './types';

const set = (done: boolean) => ({ id: 'x', weightKg: 20, value: 8, done, durationMs: done ? 30_000 : undefined });
const exercise = (id: string) => ({ id, name: id, measurement: 'load', restSeconds: 60, stepKg: 2.5, minWeightKg: 0, target: { min: 6, max: 10 } }) as never;

const session: Session = {
  id: 's',
  workoutId: 'w',
  name: 'Torso A',
  placeId: 'casa',
  startedAt: 1000,
  pausedAt: 5000,
  pausedMs: 200,
  currentExerciseIndex: 1,
  pains: [],
  skippedSlots: ['z'],
  rest: { startedAt: 1, endsAt: 2 },
  completedExerciseIndex: 1,
  ratingEndsAt: 9,
  exercises: [
    { slotId: 'a', exercise: exercise('a'), sets: [set(true), set(true)], feedback: 'moderate' },
    { slotId: 'b', exercise: exercise('b'), sets: [set(true), set(false)] },
  ],
};

describe('restart-exercise', () => {
  const restarted = sessionReducer(session, { type: 'restart-exercise', exerciseIndex: 0 });

  it('desmarca sus series y borra su valoración', () => {
    expect(restarted.exercises[0].sets.every((item) => !item.done && item.durationMs === undefined)).toBe(true);
    expect(restarted.exercises[0].feedback).toBeUndefined();
  });

  it('no toca los otros ejercicios y queda en él, aun en pausa', () => {
    expect(restarted.exercises[1].sets[0].done).toBe(true);
    expect(restarted.currentExerciseIndex).toBe(0);
    expect(restarted.pausedAt).toBe(5000);
    expect(restarted.rest).toBeUndefined();
  });
});

describe('restart-session', () => {
  const restarted = sessionReducer(session, { type: 'restart-session', now: 9000 });

  it('deja todo sin hacer y el tiempo desde cero', () => {
    expect(countSets(restarted).done).toBe(0);
    expect(restarted.startedAt).toBe(9000);
    expect(restarted.pausedAt).toBeUndefined();
    expect(restarted.pausedMs).toBeUndefined();
    expect(restarted.currentExerciseIndex).toBe(0);
  });

  it('conserva los ajustes de hoy', () => {
    expect(restarted.skippedSlots).toEqual(['z']);
    expect(restarted.exercises[1].sets[1].weightKg).toBe(20);
  });
});

describe('restart-rating', () => {
  it('vuelve a dar 30 segundos para valorar', () => {
    expect(sessionReducer({ ...session, pausedAt: undefined }, { type: 'restart-rating', now: 5000 }).ratingEndsAt).toBe(35_000);
  });
});
