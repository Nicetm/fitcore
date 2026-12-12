import { formatMonths, formatShortDate, planLastDay, type SalePlan } from '@fitcore/shared/membership';
import { money } from '@fitcore/shared/payments';

interface PlanTileProps {
  plan: SalePlan;
  /** Inicio del plan si se vende ahora; sin él no se muestra hasta cuándo dura. */
  start?: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** Plan del catálogo para elegirlo al vender: precio, duración y lo que incluye. */
export function PlanTile({ plan, start, selected, disabled, onSelect }: PlanTileProps) {
  return (
    <button type="button" className={selected ? 'tile is-on' : 'tile'} aria-pressed={selected} disabled={disabled} onClick={onSelect}>
      <span className="tile-title">{plan.nombre}</span>
      <span className="tile-price">{money.format(plan.precio)}</span>
      <span className="muted small">
        {formatMonths(plan.meses)}
        {start && ` · hasta el ${formatShortDate(planLastDay(plan.meses, start))}`}
      </span>
      {plan.descripcion && <span className="small">{plan.descripcion}</span>}
      {plan.incluye.length > 0 && (
        <ul className="tile-list small">
          {plan.incluye.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </button>
  );
}
