import { parseDecimal } from '@fitcore/training/ui/format';
import { Stepper } from '@fitcore/training/ui/Stepper';

interface NumberFieldProps {
  label: string;
  /** Texto escrito; vacío si aún no hay valor. */
  value: string;
  /** Valor típico: se muestra como ejemplo y es el punto de partida de −/+ si el campo está vacío. */
  example: number;
  min: number;
  max: number;
  step: number;
  decimal?: boolean;
  onChange: (value: string) => void;
}

function formatValue(value: number): string {
  return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}

/** Campo numérico con −/+ y escritura manual. */
export function NumberField({ label, value, example, min, max, step, decimal = true, onChange }: NumberFieldProps) {
  const current = parseDecimal(value) ?? example;
  const move = (direction: 1 | -1) => onChange(formatValue(Math.min(max, Math.max(min, current + direction * step))));
  return (
    <label className="field">
      <span className="eyebrow">{label}</span>
      <Stepper label={label} canDecrement={current > min} canIncrement={current < max} onDecrement={() => move(-1)} onIncrement={() => move(1)}>
        <input
          className="stepper-input"
          inputMode={decimal ? 'decimal' : 'numeric'}
          placeholder={`Ej. ${formatValue(example)}`}
          aria-label={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </Stepper>
    </label>
  );
}
