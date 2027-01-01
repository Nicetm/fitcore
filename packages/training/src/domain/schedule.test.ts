import { describe, expect, it } from 'vitest';
import { dayStatus, freeDaysToMove, moveDay, routinesPlannedOn } from './schedule';
import type { MovedDay, PlanRoutine, TrainingSetup } from './types';

/** Una rutina el lunes, el miércoles y el viernes. */
const routine: PlanRoutine = { id: 1, name: 'Superior', days: [1, 3, 5], exercises: [] };
const setup: TrainingSetup = { plans: [{ place: 'gimnasio', routines: [routine] }], careZones: [], homeEquipment: [], daysPerWeek: 3 };
const [plan] = setup.plans;

/** Diciembre de 2026: el lunes 28, el martes 29, el miércoles 30, el jueves 31; el viernes es el 1 de enero. */
const day = (month: number, date: number, year = 2026) => new Date(year, month, date);
const monday = day(11, 28);
const tuesday = day(11, 29);
const thursday = day(11, 31);
const noon = (date: Date) => date.getTime() + 12 * 3_600_000;

describe('freeDaysToMove', () => {
  it('ofrece solo los días de los próximos 6 sin rutina', () => {
    expect(freeDaysToMove(setup, noon(monday), []).map((free) => free.getDate())).toEqual([29, 31, 2, 3]);
  });

  it('no ofrece un día al que ya se pasó otro', () => {
    const moved = moveDay([], noon(monday), monday, thursday);
    // Hoy (lunes) queda libre porque su rutina se pasó; el jueves ya no.
    expect(freeDaysToMove(setup, noon(monday), moved).map((free) => free.getDate())).toEqual([28, 29, 2, 3]);
  });
});

describe('moveDay', () => {
  const moved = moveDay([], noon(monday), monday, thursday);

  it('deja el día de origen sin rutinas y el de destino con las suyas', () => {
    expect(routinesPlannedOn(setup, monday, moved)).toEqual([]);
    expect(routinesPlannedOn(setup, thursday, moved).map((planned) => planned.routine.name)).toEqual(['Superior']);
  });

  it('no cambia los demás días ni las semanas siguientes', () => {
    expect(routinesPlannedOn(setup, day(11, 30), moved)).toHaveLength(1);
    expect(routinesPlannedOn(setup, day(0, 4, 2027), moved)).toHaveLength(1);
    expect(routinesPlannedOn(setup, day(0, 6, 2027), moved)).toHaveLength(1);
  });

  it('hoy es de descanso y muestra el próximo día con rutina; en el día nuevo toca la rutina', () => {
    expect(dayStatus(plan, [], noon(monday), undefined, moved)).toMatchObject({ kind: 'rest', next: { day: day(11, 30) } });
    expect(dayStatus(plan, [], noon(thursday), undefined, moved)).toMatchObject({ kind: 'routine', routine: { name: 'Superior' } });
  });

  it('se puede volver a pasar desde el día nuevo y la rutina sigue al último destino', () => {
    const toTuesday = moveDay([], noon(monday), monday, tuesday);
    const again = moveDay(toTuesday, noon(tuesday), tuesday, thursday);
    expect(routinesPlannedOn(setup, monday, again)).toEqual([]);
    expect(routinesPlannedOn(setup, tuesday, again)).toEqual([]);
    expect(routinesPlannedOn(setup, thursday, again)).toHaveLength(1);
  });

  it('también pasa un día que aún no llega, incluso a hoy si hoy está libre', () => {
    const wednesday = day(11, 30);
    const toToday = moveDay([], noon(tuesday), wednesday, tuesday);
    expect(freeDaysToMove(setup, noon(tuesday), []).map((free) => free.getDate())).toEqual([29, 31, 2, 3]);
    expect(routinesPlannedOn(setup, wednesday, toToday)).toEqual([]);
    expect(dayStatus(plan, [], noon(tuesday), undefined, toToday)).toMatchObject({ kind: 'routine', routine: { name: 'Superior' } });
  });

  it('descarta los días pasados a otro que ya quedaron atrás', () => {
    const old: MovedDay[] = [{ from: monday.getTime(), to: tuesday.getTime() }];
    const today = day(0, 5, 2027);
    expect(moveDay(old, noon(today), today, day(0, 6, 2027))).toEqual([{ from: today.getTime(), to: day(0, 6, 2027).getTime() }]);
  });
});
