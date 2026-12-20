import { useState } from 'react';
import type { Exercise, PainReport } from '../domain/types';
import { useCoachSeesChange } from './coach';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseMenuProps {
  exercise: Exercise;
  started: boolean;
  onClose: () => void;
  onPain: (reports: PainReport[]) => void;
  onSkip: () => void;
}

/**
 * Menú ⋮ del ejercicio en curso. El plan lo define el trainer: el cliente solo puede reportar una
 * molestia (la app ajusta y avisa al trainer) o saltar el ejercicio hoy.
 */
export function ExerciseMenu({ exercise, started, onClose, onPain, onSkip }: ExerciseMenuProps) {
  const [reportingPain, setReportingPain] = useState(false);
  const coachSeesChange = useCoachSeesChange();

  if (reportingPain) {
    return (
      <PainSheet
        exercise={exercise}
        subtitle={`Ajustamos este ejercicio y los siguientes de hoy que exigen esa zona.${coachSeesChange}`}
        onClose={onClose}
        onPain={onPain}
      />
    );
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <div className="menu-list">
        <MenuItem title="Indicar una molestia" detail="Bajamos la carga o lo cambiamos" onClick={() => setReportingPain(true)} />
        <MenuItem title="Saltar hoy" detail={started ? 'Termina con las series que ya hiciste' : 'Lo omitimos solo en esta sesión'} onClick={onSkip} />
      </div>
    </Sheet>
  );
}

function MenuItem({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="menu-item" onClick={onClick}>
      <strong>{title}</strong>
      <span className="muted small">{detail}</span>
    </button>
  );
}
