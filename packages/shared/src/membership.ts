/** Estado de la membresía según su último día vigente, contado en días de Chile. */

/** Plan del catálogo de venta (`planes_venta`), armado por el admin. */
export interface SalePlan {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number;
  /** Duración: el plan vence `meses` después de su inicio. */
  meses: number;
  /** Al inscribirse con este plan, el primer mes lo acompaña su trainer sin costo. */
  coach_primer_mes: boolean;
  /** Lo que incluye, en orden. Es texto para el cliente: el sistema no lo controla. */
  incluye: string[];
  a_la_venta: boolean;
}

export const SALE_PLAN_SELECT = 'id, nombre, descripcion, precio, meses, coach_primer_mes, incluye, a_la_venta';

/** «1 mes», «6 meses». */
export function formatMonths(months: number): string {
  return months === 1 ? '1 mes' : `${months} meses`;
}

/** Días de anticipación con que se avisa el vencimiento (además del día anterior). */
export const RENEWAL_NOTICE_DAYS = 7;

const GYM_TIME_ZONE = 'America/Santiago';
const DAY_MS = 86_400_000;

export type MembershipStatus =
  | { kind: 'vigente'; daysLeft: number }
  | { kind: 'por-vencer'; daysLeft: number }
  | { kind: 'vencida'; daysAgo: number }
  | { kind: 'sin-membresia' };

/** Fecha de hoy en Chile como «AAAA-MM-DD». */
export function todayInChile(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: GYM_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function dayNumber(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS;
}

/** `lastDay` es el último día vigente (incluido), tal como lo guarda la base de datos. */
export function membershipStatus(lastDay: string | null, today: string = todayInChile()): MembershipStatus {
  if (!lastDay) return { kind: 'sin-membresia' };
  const daysLeft = dayNumber(lastDay) - dayNumber(today);
  if (daysLeft < 0) return { kind: 'vencida', daysAgo: -daysLeft };
  return daysLeft <= RENEWAL_NOTICE_DAYS ? { kind: 'por-vencer', daysLeft } : { kind: 'vigente', daysLeft };
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Último vencimiento que cuenta como «por vencer» hoy; sirve para filtrar en la base igual que `membershipStatus`. */
export function lastRenewalNoticeDay(today: string = todayInChile()): string {
  return isoDate(new Date(Date.parse(`${today}T00:00:00Z`) + RENEWAL_NOTICE_DAYS * DAY_MS));
}

/**
 * Último día vigente de algo que dura `months` desde `start` («AAAA-MM-DD»). Igual que `ultimo_dia` en la
 * base de datos: se suman los meses (si el día no existe en ese mes, queda el último del mes) y se resta un día.
 */
export function planLastDay(months: number, start: string): string {
  const [year, month, day] = start.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const daysInTarget = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, daysInTarget));
  return isoDate(new Date(target.getTime() - DAY_MS));
}

/** Inicio de una renovación, como `inicio_renovacion` en la base de datos: el día siguiente al vencimiento vigente o, si ya venció, hoy. */
export function renewalStart(lastDay: string | null, today: string = todayInChile()): string {
  if (!lastDay) return today;
  const next = isoDate(new Date(Date.parse(`${lastDay}T00:00:00Z`) + DAY_MS));
  return next > today ? next : today;
}

/** «9 ene 2027», para tablas. */
export function formatShortDate(isoDate: string): string {
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`))
    .replaceAll('.', '');
}

/** «9 de enero de 2027». */
export function formatLongDate(isoDate: string): string {
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
