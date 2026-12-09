import type { ReactNode } from 'react';

interface StepperProps {
  label: string;
  canDecrement: boolean;
  canIncrement: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
  children: ReactNode;
}

/** Celda editable con −/+ del mismo alto que las celdas de la tabla. */
export function Stepper({ label, canDecrement, canIncrement, onDecrement, onIncrement, children }: StepperProps) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="stepper-button" aria-label={`Bajar ${label}`} disabled={!canDecrement} onClick={onDecrement}>
        −
      </button>
      {children}
      <button type="button" className="stepper-button" aria-label={`Subir ${label}`} disabled={!canIncrement} onClick={onIncrement}>
        +
      </button>
    </div>
  );
}
