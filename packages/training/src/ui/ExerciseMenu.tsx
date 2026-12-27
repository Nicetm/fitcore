import { useState } from 'react';
import type { Exercise, PainReport } from '../domain/types';
import { ActionButton } from './ActionButton';
import { useCoachSeesChange } from './coach';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseMenuProps {
  exercise: Exercise;
  started: boolean;
  /** Series hechas en toda la sesión: reiniciarla las borra, por eso se confirma. */
  sessionDoneSets: number;
  onClose: () => void;
  onPain: (reports: PainReport[]) => void;
  onSkip: () => void;
  onRestartExercise: () => void;
  onRestartSession: () => void;
}

type View = 'menu' | 'pain' | 'restart-session';

/**
 * Menú ⋮ del ejercicio en curso. El plan lo define el trainer: el cliente puede reportar una
 * molestia (la app ajusta y avisa al trainer), saltar el ejercicio hoy o repetir lo ya hecho.
 */
export function ExerciseMenu(props: ExerciseMenuProps) {
  const { exercise, started, sessionDoneSets, onClose, onPain, onSkip, onRestartExercise, onRestartSession } = props;
  const [view, setView] = useState<View>('menu');
  const coachSeesChange = useCoachSeesChange();

  if (view === 'pain') {
    return (
      <PainSheet
        exercise={exercise}
        subtitle={`Ajustamos este ejercicio y los siguientes de hoy que exigen esa zona.${coachSeesChange}`}
        onClose={onClose}
        onPain={onPain}
      />
    );
  }

  if (view === 'restart-session') {
    return (
      <Sheet
        title="¿Reiniciar la sesión?"
        subtitle={`Se borran las ${sessionDoneSets} series que llevas y el tiempo vuelve a cero.`}
        onClose={onClose}
      >
        <div className="sheet-actions">
          <ActionButton icon="refresh" label="Reiniciar sesión" onClick={onRestartSession} />
          <ActionButton variant="ghost" icon="back" label="Cancelar" onClick={onClose} />
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <div className="menu-list">
        <MenuItem title="Indicar una molestia" detail="Bajamos la carga o lo cambiamos" onClick={() => setView('pain')} />
        <MenuItem title="Saltar hoy" detail={started ? 'Termina con las series que ya hiciste' : 'Lo omitimos solo en esta sesión'} onClick={onSkip} />
        {started && <MenuItem title="Repetir este ejercicio" detail="Desmarca sus series para hacerlas de nuevo" onClick={onRestartExercise} />}
        {sessionDoneSets > 0 && (
          <MenuItem title="Reiniciar la sesión" detail="Empieza de cero, sin series hechas" onClick={() => setView('restart-session')} />
        )}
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
