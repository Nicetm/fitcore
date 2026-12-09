/** Estado de la membresía según su último día vigente, contado en días de Chile. */

export type MembershipPlan = 'mensual' | 'semestral' | 'anual';

export const PLAN_LABELS: Record<MembershipPlan, string> = {
  mensual: 'Mensual',
  semestral: 'Semestral',
  anual: 'Anual',
};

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

/** «9 de enero de 2027». */
export function formatLongDate(isoDate: string): string {
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
