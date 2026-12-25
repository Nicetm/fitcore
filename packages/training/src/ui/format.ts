import { isSameDay } from '../domain/history';
import type { Prescription } from '../domain/progression';
import type { Measurement, WeightUnit } from '../domain/types';
import { toDisplayWeight } from '../domain/units';

const numberFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });
const integerFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const longDateFormat = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDateFormat = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric' });

const MORNING_START_HOUR = 6;
const MORNING_END_HOUR = 12;
const AFTERNOON_END_HOUR = 20;

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

export function formatWeight(weightKg: number, unit: WeightUnit): string {
  return `${numberFormat.format(toDisplayWeight(weightKg, unit))} ${unit}`;
}

export function formatVolume(weightKg: number, unit: WeightUnit): string {
  return integerFormat.format(toDisplayWeight(weightKg, unit));
}

/** «1 serie», «3 series». */
export function formatSetCount(sets: number): string {
  return sets === 1 ? '1 serie' : `${sets} series`;
}

export function formatValue(measurement: Measurement, value: number): string {
  return measurement === 'time' ? formatSeconds(value) : `${value} reps`;
}

/** «45 s», «20 min» o «1 min 30 s»: los tiempos largos (cardio) se leen mejor en minutos. */
function formatSeconds(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

export function formatPrescription(measurement: Measurement, prescription: Prescription, unit: WeightUnit): string {
  return measurement === 'load'
    ? `${formatWeight(prescription.weightKg, unit)} × ${prescription.value}`
    : formatValue(measurement, prescription.value);
}

/** «1:04» o, desde una hora, «1:05:09». */
export function formatClock(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** Las fechas se muestran como rótulo al inicio de línea: «Miércoles, 9 de diciembre». */
function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es-CL') + text.slice(1);
}

export function formatLongDate(timestamp: number): string {
  return capitalize(longDateFormat.format(timestamp));
}

export function formatShortDate(timestamp: number): string {
  return capitalize(shortDateFormat.format(timestamp));
}

/** Para «Nos vemos …»: «mañana» o «el jueves 17». */
export function formatNextDay(day: Date, now: number): string {
  const today = new Date(now);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  return isSameDay(tomorrow, day.getTime()) ? 'mañana' : `el ${shortDateFormat.format(day)}`;
}

export function greeting(timestamp: number): string {
  const hour = new Date(timestamp).getHours();
  if (hour < MORNING_START_HOUR) return 'Buenas noches';
  if (hour < MORNING_END_HOUR) return 'Buenos días';
  if (hour < AFTERNOON_END_HOUR) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Acepta coma o punto decimal; devuelve `undefined` si el texto no es un número. */
export function parseDecimal(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
}
