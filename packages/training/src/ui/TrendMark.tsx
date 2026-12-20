import type { Trend } from '../domain/progression';
import { Icon, type IconName } from '@fitcore/brand/Icons';

const MARKS: Record<Trend, { icon: IconName; className: string; label: string }> = {
  up: { icon: 'arrow-up', className: 'trend-up', label: 'sube' },
  same: { icon: 'equal', className: 'trend-same', label: 'se mantiene' },
  down: { icon: 'arrow-down', className: 'trend-down', label: 'baja' },
};

export function TrendMark({ trend }: { trend: Trend }) {
  const { icon, className, label } = MARKS[trend];
  return (
    <span className={className} role="img" aria-label={label}>
      <Icon name={icon} />
    </span>
  );
}
