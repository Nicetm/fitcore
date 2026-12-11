/** Acompañamiento personal en el gimnasio: bloques semanales de 1 hora con un trainer, por un mes. */
import { WEEKDAY_LABELS, type Weekday } from './plan';

/** Bloque semanal: día (1 = lunes … 7 = domingo) y hora de inicio, igual que en la base de datos. */
export interface WeeklySlot {
  day: Weekday;
  hour: number;
}

/** Horas en que puede partir un bloque en la grilla de disponibilidad del trainer (el último termina a las 23:00). */
export const SLOT_HOURS: number[] = Array.from({ length: 17 }, (_, index) => index + 6);

/** «07:00». */
export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function sameSlot(a: WeeklySlot, b: WeeklySlot): boolean {
  return a.day === b.day && a.hour === b.hour;
}

export function compareSlots(a: WeeklySlot, b: WeeklySlot): number {
  return a.day - b.day || a.hour - b.hour;
}

/** «lunes 19:00, miércoles 19:00». */
export function describeSlots(slots: WeeklySlot[]): string {
  return [...slots]
    .sort(compareSlots)
    .map((slot) => `${WEEKDAY_LABELS[slot.day]} ${formatHour(slot.hour)}`)
    .join(', ');
}
