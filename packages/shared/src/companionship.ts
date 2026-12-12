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

/** Días por semana que cubre un mes de acompañamiento, como máximo. La base de datos aplica el mismo límite. */
export const MAX_COMPANION_DAYS = 3;

export function sameSlot(a: WeeklySlot, b: WeeklySlot): boolean {
  return a.day === b.day && a.hour === b.hour;
}

/** Se puede elegir un bloque si ese día ya tiene uno (se cambia la hora) o si aún no se llega al máximo de días. */
export function canPickSlot(chosen: WeeklySlot[], slot: WeeklySlot): boolean {
  return chosen.some((current) => current.day === slot.day) || chosen.length < MAX_COMPANION_DAYS;
}

/**
 * Elegir o quitar un bloque: tocar el elegido lo quita; otro del mismo día lo reemplaza (un bloque por día);
 * uno de un día nuevo se agrega si no se pasa del máximo.
 */
export function toggleSlot(chosen: WeeklySlot[], slot: WeeklySlot): WeeklySlot[] {
  const sameDay = chosen.find((current) => current.day === slot.day);
  const others = chosen.filter((current) => current.day !== slot.day);
  if (sameDay && sameSlot(sameDay, slot)) return others;
  return canPickSlot(chosen, slot) ? [...others, slot] : chosen;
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
