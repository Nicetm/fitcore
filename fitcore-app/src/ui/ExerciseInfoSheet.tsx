import { useState } from 'react';
import type { PlannedExercise } from '../domain/routine';
import type { PainReport, WeightUnit } from '../domain/types';
import { CoverImage, exerciseImage } from './CoverImage';
import { formatPrescription } from './format';
import { EQUIPMENT_LABELS, ZONE_LABELS } from './labels';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseInfoSheetProps {
  planned: PlannedExercise;
  unit: WeightUnit;
  onClose: () => void;
  /** Molestia de hoy reportada desde la ficha: ajusta la rutina antes de empezar. */
  onPain: (report: PainReport) => void;
}

/** Ficha del ejercicio desde el inicio: qué trabaja, qué necesita y qué indicó el trainer. */
export function ExerciseInfoSheet({ planned, unit, onClose, onPain }: ExerciseInfoSheetProps) {
  const { exercise, sets, prescription, replacedForPain } = planned;
  const [reportingPain, setReportingPain] = useState(false);
  const equipment = exercise.requires.length === 0 ? 'Peso corporal' : exercise.requires.map((item) => EQUIPMENT_LABELS[item]).join(', ');

  if (reportingPain) {
    return <PainSheet exercise={exercise} subtitle="Ajustamos los ejercicios de hoy que cargan esa zona." onClose={onClose} onPain={onPain} />;
  }

  return (
    <Sheet title={exercise.name} eyebrow={exercise.muscle} onClose={onClose}>
      <div className="info-media">
        <CoverImage src={exerciseImage(exercise.id)} className="cover" />
      </div>
      <dl className="info-list">
        <div>
          <dt className="muted small">Hoy</dt>
          <dd>
            {sets} series · {formatPrescription(exercise.measurement, prescription, unit)}
          </dd>
        </div>
        <div>
          <dt className="muted small">Equipo</dt>
          <dd>{equipment}</dd>
        </div>
        <div>
          <dt className="muted small">Trabaja</dt>
          <dd>{exercise.works.join(', ')}</dd>
        </div>
        {exercise.stresses.length > 0 && (
          <div>
            <dt className="muted small">Exige a</dt>
            <dd>
              {exercise.stresses.map((zone) => ZONE_LABELS[zone]).join(', ')}
              <span className="muted small info-note">
                Si te molesta alguna,{' '}
                <button type="button" className="link-button" onClick={() => setReportingPain(true)}>
                  indícalo aquí
                </button>
                .
              </span>
            </dd>
          </div>
        )}
      </dl>
      {replacedForPain && (
        <p className="banner">
          Reemplaza hoy a {replacedForPain.name}, que exige {ZONE_LABELS[replacedForPain.zone].toLowerCase()}. Tu trainer verá el cambio.
        </p>
      )}
    </Sheet>
  );
}
