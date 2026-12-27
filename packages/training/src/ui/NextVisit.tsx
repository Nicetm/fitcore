import type { Upcoming } from '../domain/schedule';
import { formatNextDay } from './format';

/** «Pierna», «Pierna y Brazos», «Torso, Pierna y Brazos». */
export function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** «Nos vemos el lunes 14 para Pierna y Brazos.»: cierre del día en el resumen y en el inicio. */
export function NextVisit({ upcoming, now }: { upcoming: Upcoming; now: number }) {
  return (
    <p className="next-visit">
      Nos vemos <strong>{formatNextDay(upcoming.day, now)}</strong> para <strong>{joinNames(upcoming.routines.map((routine) => routine.name))}</strong>.
    </p>
  );
}
