import type { Session } from '@fitcore/training/domain/types';
import { describe, expect, it } from 'vitest';
import { dayResult, parseVoice, restCues, voiceResult, type DayInfo } from './voice';

const day: DayInfo = {
  today: { kind: 'routine', name: 'Superior y cardio', exercises: 10, minutes: 60 },
  asksDayCheck: false,
  week: { days: 2, target: 5 },
  kcal: 2100,
  water: { glasses: 4, goal: 11 },
};

function session(overrides: Partial<Session> = {}): Session {
  const exercise = (id: string) => ({ id, name: id, measurement: 'load', restSeconds: 60 }) as never;
  return {
    id: 's',
    workoutId: 'w',
    name: 'Superior',
    placeId: 'casa',
    startedAt: 0,
    currentExerciseIndex: 0,
    pains: [],
    exercises: [
      { slotId: 'a', exercise: exercise('Press banca'), sets: [{ id: '1', weightKg: 20, value: 8, done: true }] },
      { slotId: 'b', exercise: exercise('Remo'), sets: [{ id: '2', weightKg: 20, value: 8, done: false }] },
    ],
    ...overrides,
  };
}

describe('parseVoice', () => {
  it('sin el nombre del coach no hace nada', () => {
    expect(parseVoice('terminar serie', 'coach')).toBeUndefined();
  });

  it('reconoce las órdenes después del nombre', () => {
    expect(parseVoice('coach terminar serie', 'coach')).toBe('finish-set');
    expect(parseVoice('coach empezar entrenamiento', 'coach')).toBe('start');
    expect(parseVoice('coach cuánta agua llevo', 'coach')).toBe('water');
  });

  it('acepta la respuesta sola justo después de preguntar cómo le fue', () => {
    expect(parseVoice('muy fácil', 'coach', 'rate')).toBe('rate-very-easy');
    expect(parseVoice('fácil', 'coach', 'rate')).toBe('rate-easy');
    expect(parseVoice('no llegué', 'coach', 'rate')).toBe('rate-missed');
  });
});

describe('voiceResult: valoración por voz', () => {
  it('guarda la valoración y pasa al siguiente ejercicio', () => {
    const result = voiceResult(session({ completedExerciseIndex: 0 }), 'rate-easy', 0, 'coach');
    expect(result.action).toEqual({ type: 'rate-exercise', exerciseIndex: 0, feedback: 'easy', advance: true });
    expect(result.reply).toBe('Anotado: fácil. Sigue Remo.');
  });
});

describe('restCues', () => {
  it('avisa al empezar, a los 30 y 10 segundos y al terminar', () => {
    const cues = restCues(session({ rest: { startedAt: 0, endsAt: 60_000 }, currentExerciseIndex: 1 }));
    expect(cues.map((cue) => cue.secondsLeft)).toEqual([60, 30, 10, 0]);
    expect(cues[0].text).toContain('Recuerda hidratarte');
  });

  it('en un descanso corto omite los avisos que se pisarían', () => {
    expect(restCues(session({ rest: { startedAt: 0, endsAt: 15_000 } })).map((cue) => cue.secondsLeft)).toEqual([15, 0]);
  });
});

describe('dayResult: fuera de la sesión', () => {
  it('cuenta lo de hoy, la semana y el agua', () => {
    expect(dayResult('whats-next', day, 'coach').reply).toBe('Hoy te toca Superior y cardio: 10 ejercicios, unos 60 minutos.');
    expect(dayResult('water', day, 'coach').reply).toBe('Llevas 4 de 11 vasos de agua. Te faltan 7.');
  });

  it('«empezar entrenamiento» empieza la rutina de hoy; en un día de descanso, no', () => {
    expect(dayResult('start', day, 'coach')).toEqual({ reply: 'Vamos con Superior y cardio.', start: true });
    expect(dayResult('start', { ...day, today: { kind: 'rest' } }, 'coach').start).toBeUndefined();
  });
});
