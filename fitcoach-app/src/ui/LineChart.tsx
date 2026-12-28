export interface ChartPoint {
  at: number;
  value: number;
}

export interface ChartSeries {
  label: string;
  points: ChartPoint[];
}

const WIDTH = 320;
const HEIGHT = 180;
const PAD = { top: 12, right: 12, bottom: 26, left: 44 };
const PLOT_WIDTH = WIDTH - PAD.left - PAD.right;
const PLOT_HEIGHT = HEIGHT - PAD.top - PAD.bottom;
/** Margen arriba y abajo de la línea, como parte del rango de valores. */
const RANGE_MARGIN = 0.15;

const dayFormat = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' });

function format(value: number): string {
  return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}

/**
 * Gráfico de líneas de valores en el tiempo: cada fecha es un paso igual en el eje horizontal (los controles son
 * periódicos) y el vertical va del menor al mayor valor. La primera serie va en naranjo y la segunda en blanco.
 */
export function LineChart({ series, unit }: { series: ChartSeries[]; unit: string }) {
  const points = series.flatMap((line) => line.points);
  const times = [...new Set(points.map(({ at }) => at))].sort((a, b) => a - b);
  const values = points.map(({ value }) => value);
  const first = times[0];
  const last = times[times.length - 1];
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Si todos los valores son iguales, se abre un rango de 1 para que la línea quede al medio.
  const margin = high === low ? 1 : (high - low) * RANGE_MARGIN;
  const bottom = low - margin;
  const top = high + margin;
  const x = (at: number) => PAD.left + (times.length === 1 ? PLOT_WIDTH / 2 : (times.indexOf(at) / (times.length - 1)) * PLOT_WIDTH);
  const y = (value: number) => PAD.top + ((top - value) / (top - bottom)) * PLOT_HEIGHT;
  // Las guías marcan el menor y el mayor valor anotado, para leerlos sin calcular.
  const ticks = high === low ? [low] : [low, high];
  const description = series
    .map(({ label, points: line }) => `${label}: ${line.map(({ at, value }) => `${dayFormat.format(at)} ${format(value)} ${unit}`).join(', ')}`)
    .join('. ');

  return (
    <figure className="line-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={description}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="chart-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} />
            <text className="chart-label" x={PAD.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {format(tick)}
            </text>
          </g>
        ))}
        <text className="chart-label" x={x(first)} y={HEIGHT - 6} textAnchor={times.length === 1 ? 'middle' : 'start'}>
          {dayFormat.format(first)}
        </text>
        {times.length > 1 && (
          <text className="chart-label" x={x(last)} y={HEIGHT - 6} textAnchor="end">
            {dayFormat.format(last)}
          </text>
        )}
        {series.map(({ label, points: line }, index) => (
          <g key={label} className={`chart-series chart-series-${index}`}>
            <polyline points={line.map(({ at, value }) => `${x(at)},${y(value)}`).join(' ')} />
            {line.map(({ at, value }) => (
              <circle key={at} cx={x(at)} cy={y(value)} r={3.5} />
            ))}
          </g>
        ))}
      </svg>
      {series.length > 1 && (
        <figcaption className="chart-legend">
          {series.map(({ label }, index) => (
            <span key={label} className={`chart-key chart-series-${index}`}>
              {label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
