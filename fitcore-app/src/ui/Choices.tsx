interface Option<T> {
  value: T;
  label: string;
  detail?: string;
}

interface OptionCardsProps<T> {
  options: Option<T>[];
  value: T | undefined;
  columns?: 1 | 2 | 3 | 4;
  onChange: (value: T) => void;
}

/** Selección única en tarjetas. */
export function OptionCards<T extends string | number>({ options, value, columns = 1, onChange }: OptionCardsProps<T>) {
  return (
    <div className={`option-grid cols-${columns}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? 'option is-on' : 'option'}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          <strong>{option.label}</strong>
          {option.detail && <span className="muted small">{option.detail}</span>}
        </button>
      ))}
    </div>
  );
}

interface PillsProps<T> {
  options: Option<T>[];
  selected: T[];
  onToggle: (value: T) => void;
}

/** Selección múltiple en píldoras. */
export function Pills<T extends string>({ options, selected, onToggle }: PillsProps<T>) {
  return (
    <div className="pills">
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <button key={option.value} type="button" className={on ? 'pill is-on' : 'pill'} aria-pressed={on} onClick={() => onToggle(option.value)}>
            {on ? '✓ ' : ''}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function toggleValue<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}
