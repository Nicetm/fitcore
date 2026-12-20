import type { WeightUnit } from '../domain/types';

interface UnitToggleProps {
  unit: WeightUnit;
  onChange: (unit: WeightUnit) => void;
}

const UNITS: WeightUnit[] = ['kg', 'lb'];

export function UnitToggle({ unit, onChange }: UnitToggleProps) {
  return (
    <div className="segmented" role="group" aria-label="Unidad de peso">
      {UNITS.map((option) => (
        <button
          key={option}
          type="button"
          className={option === unit ? 'segmented-option is-selected' : 'segmented-option'}
          aria-pressed={option === unit}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
