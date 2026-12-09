import type { Trend } from '../domain/progression';

const MARKS: Record<Trend, { symbol: string; className: string; label: string }> = {
  up: { symbol: '▲', className: 'trend-up', label: 'sube' },
  same: { symbol: '=', className: 'trend-same', label: 'se mantiene' },
  down: { symbol: '▼', className: 'trend-down', label: 'baja' },
};

export function TrendMark({ trend }: { trend: Trend }) {
  const { symbol, className, label } = MARKS[trend];
  return (
    <span className={className} aria-label={label}>
      {symbol}
    </span>
  );
}
