import type { Exercise } from '../domain/types';
import { ZONE_LABELS } from './labels';
import { Sheet } from './Sheet';

interface ExerciseDemoSheetProps {
  exercise: Exercise;
  mediaUrl: string;
  onClose: () => void;
}

/** Animación del ejercicio en grande durante el entrenamiento, para revisar la técnica entre series. */
export function ExerciseDemoSheet({ exercise, mediaUrl, onClose }: ExerciseDemoSheetProps) {
  return (
    <Sheet title={exercise.name} subtitle={exercise.muscle} onClose={onClose}>
      <img className="exercise-demo" src={mediaUrl} alt={`Cómo se hace ${exercise.name}`} />
      <dl className="info-list">
        <div className="info-row">
          <dt className="muted small">Trabaja</dt>
          <dd className="item-text">{exercise.works.join(', ')}</dd>
        </div>
        {exercise.stresses.length > 0 && (
          <div className="info-row">
            <dt className="muted small">Exige a</dt>
            <dd className="item-text">{exercise.stresses.map((zone) => ZONE_LABELS[zone]).join(', ')}</dd>
          </div>
        )}
      </dl>
    </Sheet>
  );
}
