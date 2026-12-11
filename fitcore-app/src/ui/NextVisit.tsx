import { formatNextDay } from './format';

/** «Nos vemos el jueves 17 para Torso.»: cierre del día en el resumen y en el inicio. */
export function NextVisit({ day, routineName, now }: { day: Date; routineName: string; now: number }) {
  return (
    <p className="next-visit">
      Nos vemos <strong>{formatNextDay(day, now)}</strong> para <strong>{routineName}</strong>.
    </p>
  );
}
