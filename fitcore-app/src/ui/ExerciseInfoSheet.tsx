import { useState } from 'react';
import type { ReplaceReason } from '../domain/adaptation';
import type { PlannedExercise } from '../domain/routine';
import type { Exercise, PainReport, WeightUnit, Zone } from '../domain/types';
import { CoverImage, exerciseImage } from './CoverImage';
import { formatPrescription } from './format';
import { EQUIPMENT_LABELS, REASON_TEXT, ZONE_LABELS } from './labels';
import { PainSheet } from './PainSheet';
import { Sheet } from './Sheet';

interface ExerciseInfoSheetProps {
  planned: PlannedExercise;
  careZones: Zone[];
  unit: WeightUnit;
  onClose: () => void;
  /** Molestia de hoy reportada desde la ficha: ajusta la rutina antes de empezar. */
  onPain: (report: PainReport) => void;
}

export function describeZones(zones: Zone[]): string {
  return zones.map((zone) => ZONE_LABELS[zone].toLowerCase()).join(', ');
}

/** Frase «Elegido en vez de X porque …» del ejercicio de la rutina. */
export function explainChoice(instead: { exercise: Exercise; reason: ReplaceReason }, careZones: Zone[]): string {
  const zones = describeZones(instead.exercise.stresses.filter((zone) => careZones.includes(zone)));
  return `Elegido en vez de ${instead.exercise.name} porque ${REASON_TEXT[instead.reason](zones)}.`;
}

/** Ficha del ejercicio desde el inicio: qué trabaja, qué necesita y por qué está en la rutina. */
export function ExerciseInfoSheet({ planned, careZones, unit, onClose, onPain }: ExerciseInfoSheetProps) {
  const { exercise, sets, prescription, instead } = planned;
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
      {instead && <p className="banner">{explainChoice(instead, careZones)}</p>}
    </Sheet>
  );
}
