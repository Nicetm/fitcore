import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { useState } from 'react';
import type { PlannedExercise } from '../domain/routine';
import type { PainReport, WeightUnit } from '../domain/types';
import { ActionButton } from './ActionButton';
import { useCoachSeesChange } from './coach';
import { formatPrescription, formatSetCount } from './format';
import { EQUIPMENT_LABELS, ZONE_LABELS } from './labels';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseInfoSheetProps {
  planned: PlannedExercise;
  unit: WeightUnit;
  onClose: () => void;
  /** Molestia de hoy reportada desde la ficha: ajusta la rutina antes de empezar. */
  onPain: (reports: PainReport[]) => void;
}

/** Ficha del ejercicio desde el inicio: qué trabaja, qué necesita y qué indicó el trainer. */
export function ExerciseInfoSheet({ planned, unit, onClose, onPain }: ExerciseInfoSheetProps) {
  const { exercise, sets, prescription, replacedForPain } = planned;
  const [reportingPain, setReportingPain] = useState(false);
  const coachSeesChange = useCoachSeesChange();
  const mediaUrl = exerciseMediaUrl(exercise.id);
  const equipment = exercise.requires.length === 0 ? 'Peso corporal' : exercise.requires.map((item) => EQUIPMENT_LABELS[item]).join(', ');

  if (reportingPain) {
    return <PainSheet exercise={exercise} subtitle="Ajustamos los ejercicios de hoy que cargan esa zona." onClose={onClose} onPain={onPain} />;
  }

  const rows: [string, string][] = [
    ['Hoy', `${formatSetCount(sets)} · ${formatPrescription(exercise.measurement, prescription, unit)}`],
    ['Equipo', equipment],
    ['Trabaja', exercise.works.join(', ')],
  ];
  if (exercise.stresses.length > 0) rows.push(['Exige a', exercise.stresses.map((zone) => ZONE_LABELS[zone]).join(', ')]);

  return (
    <Sheet title={exercise.name} subtitle={exercise.muscle} onClose={onClose}>
      {mediaUrl && <img className="exercise-demo" src={mediaUrl} alt={`Cómo se hace ${exercise.name}`} />}
      <dl className="info-list">
        {rows.map(([label, value]) => (
          <div key={label} className="info-row">
            <dt className="muted small">{label}</dt>
            <dd className="item-text">{value}</dd>
          </div>
        ))}
      </dl>
      {replacedForPain && (
        <p className="banner">
          Reemplaza hoy a {replacedForPain.name}, que exige {ZONE_LABELS[replacedForPain.zone].toLowerCase()}.{coachSeesChange}
        </p>
      )}
      <div className="sheet-actions">
        <ActionButton icon="heart" label="Indicar una molestia" onClick={() => setReportingPain(true)} />
      </div>
    </Sheet>
  );
}
