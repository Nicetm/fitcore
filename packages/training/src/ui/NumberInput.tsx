import { formatNumber, parseDecimal } from './format';

interface NumberInputProps {
  value: number;
  label: string;
  decimal: boolean;
  className: string;
  disabled?: boolean;
  onCommit: (value: number) => void;
}

/** Campo numérico que confirma al perder el foco; se remonta cuando cambia el valor confirmado. */
export function NumberInput({ value, label, decimal, className, disabled = false, onCommit }: NumberInputProps) {
  const display = formatNumber(value);

  return (
    <input
      key={display}
      className={className}
      defaultValue={display}
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      aria-label={label}
      disabled={disabled}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const parsed = parseDecimal(event.target.value);
        event.target.value = display;
        if (parsed !== undefined && parsed !== value) onCommit(parsed);
      }}
    />
  );
}
