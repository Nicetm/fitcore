import { membershipStatus } from '@fitcore/shared/membership';

function days(count: number): string {
  return count === 1 ? '1 día' : `${count} días`;
}

/** Estado de la membresía para listados y fichas. */
export function MembershipBadge({ lastDay }: { lastDay: string | null }) {
  const status = membershipStatus(lastDay);
  switch (status.kind) {
    case 'sin-membresia':
      return <span className="badge danger">Sin membresía</span>;
    case 'vencida':
      return <span className="badge danger">Vencida hace {days(status.daysAgo)}</span>;
    case 'por-vencer':
      return <span className="badge warning">{status.daysLeft === 0 ? 'Vence hoy' : `Vence en ${days(status.daysLeft)}`}</span>;
    case 'vigente':
      return <span className="badge ok">Vigente</span>;
  }
}
