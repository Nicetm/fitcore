import { money } from '@fitcore/shared/payments';

/** Lo escrito con formato de plata, y si cambia, cuánto era. */
export function PriceHint({ value, saved }: { value: string; saved?: number }) {
  const amount = Number(value);
  if (value === '' || !Number.isFinite(amount)) return null;
  return (
    <small className="muted">
      {money.format(amount)}
      {saved !== undefined && saved !== amount && ` · hoy cobra ${money.format(saved)}`}
    </small>
  );
}
