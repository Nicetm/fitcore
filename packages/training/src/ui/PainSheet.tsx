import { useState } from 'react';
import type { Exercise, PainReport } from '../domain/types';
import { ActionButton } from './ActionButton';
import { PainPicker } from './PainPicker';
import { Sheet } from './Sheet';

interface PainSheetProps {
  exercise: Exercise;
  subtitle: string;
  onClose: () => void;
  onPain: (reports: PainReport[]) => void;
}

/** «¿Qué te molesta?» para un ejercicio: propone primero las zonas que exige. */
export function PainSheet({ exercise, subtitle, onClose, onPain }: PainSheetProps) {
  const [pains, setPains] = useState<PainReport[]>([]);

  return (
    <Sheet eyebrow={exercise.name} title="¿Qué te molesta?" subtitle={subtitle} onClose={onClose}>
      <PainPicker pains={pains} suggested={exercise.stresses} onChange={setPains} />
      <div className="sheet-actions">
        <ActionButton icon="check" label="Ajustar ejercicios" disabled={pains.length === 0} onClick={() => onPain(pains)} />
      </div>
    </Sheet>
  );
}
