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
    <Sheet
      eyebrow={exercise.name}
      title="¿Qué te molesta?"
      subtitle={subtitle}
      onClose={onClose}
      action={<ActionButton icon="check" label="Ajustar rutina" width="grow" disabled={pains.length === 0} onClick={() => onPain(pains)} />}
    >
      <PainPicker pains={pains} suggested={exercise.stresses} onChange={setPains} />
    </Sheet>
  );
}
