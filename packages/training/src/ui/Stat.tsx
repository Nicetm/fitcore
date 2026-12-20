import { Icon, type IconName } from '@fitcore/brand/Icons';

/** Tarjeta de métrica: valor, ícono y rótulo. La usan el inicio y el resumen de la sesión. */
export function Stat({ icon, value, label }: { icon: IconName; value: string | number; label: string }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <strong className="stat-value">{value}</strong>
        <Icon name={icon} />
      </div>
      <span className="stat-label">{label}</span>
    </div>
  );
}
