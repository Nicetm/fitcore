import { useState } from 'react';
import type { Exercise, PainReport } from '../domain/types';
import { CoverImage, exerciseImage } from './CoverImage';
import { EQUIPMENT_LABELS } from './labels';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseMenuProps {
  exercise: Exercise;
  started: boolean;
  alternatives: Exercise[];
  onClose: () => void;
  onReplace: (exercise: Exercise, permanent: boolean) => void;
  onPain: (report: PainReport) => void;
  onExclude: () => void;
  onSkip: () => void;
}

type View = 'menu' | 'replace' | 'pain';

/** Menú ⋯ del ejercicio en curso. */
export function ExerciseMenu(props: ExerciseMenuProps) {
  const { exercise, started, onClose, onExclude, onSkip } = props;
  const [view, setView] = useState<View>('menu');

  if (view === 'replace') return <ReplaceView {...props} />;
  if (view === 'pain') {
    return (
      <PainSheet
        exercise={exercise}
        subtitle="Ajustamos este ejercicio y los siguientes de hoy que cargan esa zona."
        onClose={onClose}
        onPain={props.onPain}
      />
    );
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <div className="menu-list">
        {!started && (
          <MenuItem title="Reemplazar" detail="Otro ejercicio del mismo músculo con tu equipo" onClick={() => setView('replace')} />
        )}
        <MenuItem title="Me molesta" detail="Bajamos la carga o lo cambiamos" onClick={() => setView('pain')} />
        <MenuItem title="No recomendar más" detail={started ? 'No volverá a aparecer en tus rutinas' : 'Lo cambiamos ahora y no volverá a aparecer'} onClick={onExclude} />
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

function ReplaceView({ exercise, alternatives, onClose, onReplace }: ExerciseMenuProps) {
  const [selected, setSelected] = useState<Exercise | undefined>(alternatives[0]);

  return (
    <Sheet eyebrow={`Reemplazar ${exercise.name}`} title="Elige una alternativa" subtitle="Mismo músculo, con tu equipo y sin cargar tus zonas a cuidar." onClose={onClose}>
      {alternatives.length === 0 ? (
        <p className="muted small sheet-label">No hay alternativas con tu equipo y tus zonas a cuidar.</p>
      ) : (
        <div className="alternatives">
          {alternatives.map((alternative, index) => (
            <button
              key={alternative.id}
              type="button"
              className={selected?.id === alternative.id ? 'alternative is-on' : 'alternative'}
              aria-pressed={selected?.id === alternative.id}
              onClick={() => setSelected(alternative)}
            >
              <span className="alternative-thumb">
                <CoverImage src={exerciseImage(alternative.id)} className="cover" />
              </span>
              <span className="alternative-text">
                <strong>{alternative.name}</strong>
                <span className="muted small">
                  {alternative.muscle} · {alternative.requires.length === 0 ? 'peso corporal' : alternative.requires.map((item) => EQUIPMENT_LABELS[item].toLowerCase()).join(', ')}
                </span>
              </span>
              {index === 0 && <span className="tag">Sugerida</span>}
            </button>
          ))}
        </div>
      )}
      <div className="sheet-actions">
        <button type="button" className="button button-ghost button-grow" disabled={!selected} onClick={() => selected && onReplace(selected, false)}>
          Solo hoy
        </button>
        <button type="button" className="button button-primary button-grow" disabled={!selected} onClick={() => selected && onReplace(selected, true)}>
          Siempre
        </button>
      </div>
    </Sheet>
  );
}

