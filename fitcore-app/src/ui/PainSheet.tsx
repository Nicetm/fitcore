import { useState } from 'react';
import type { Exercise, PainReport, Severity, Zone } from '../domain/types';
import { PainPicker } from './PainPicker';
import { Sheet } from './Sheet';

interface PainSheetProps {
  exercise: Exercise;
  subtitle: string;
  onClose: () => void;
  onPain: (report: PainReport) => void;
}

/** «¿Qué te molesta?» para un ejercicio: propone primero las zonas que exige. */
export function PainSheet({ exercise, subtitle, onClose, onPain }: PainSheetProps) {
  const [zone, setZone] = useState<Zone | undefined>(exercise.stresses[0]);
  const [severity, setSeverity] = useState<Severity>('mild');

  return (
    <Sheet eyebrow={exercise.name} title="¿Qué te molesta?" subtitle={subtitle} onClose={onClose}>
      <PainPicker
        zone={zone}
        severity={severity}
        suggested={exercise.stresses}
        onChange={(nextZone, nextSeverity) => {
          setZone(nextZone);
          setSeverity(nextSeverity);
        }}
      />
      <div className="sheet-actions">
        <button type="button" className="button button-primary button-block" disabled={!zone} onClick={() => zone && onPain({ zone, severity })}>
          Ajustar
        </button>
      </div>
    </Sheet>
  );
}
