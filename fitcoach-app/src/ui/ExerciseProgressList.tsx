import { Icon } from '@fitcore/brand/Icons';
import type { ExerciseMark, ExerciseProgress } from '@fitcore/training/domain/progress';
import type { WeightUnit } from '@fitcore/training/domain/types';
import { ExerciseThumb } from '@fitcore/training/ui/ExerciseThumb';
import { formatLongDate, formatPrescription, formatWeight } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';

/** «+10 kg desde que empezaste» o «+4 reps»: la mejor marca contra la primera. */
function describeGain({ exercise, marks, best }: ExerciseProgress, unit: WeightUnit): string | undefined {
  const first = marks[0];
  if (marks.length < 2 || best.score <= first.score) return undefined;
  if (exercise.measurement === 'load') {
    const kg = best.weightKg - first.weightKg;
    return kg > 0 ? `+${formatWeight(kg, unit)} desde que empezaste` : `+${best.value - first.value} reps con más carga`;
  }
  const unitLabel = exercise.measurement === 'time' ? 's' : 'reps';
  return `+${best.value - first.value} ${unitLabel} desde que empezaste`;
}

/** Cada ejercicio entrenado con su récord y cuánto ha subido; al tocarlo se ven todas sus sesiones. */
export function ExerciseProgressList({ progress, unit }: { progress: ExerciseProgress[]; unit: WeightUnit }) {
  const [shown, setShown] = useState<ExerciseProgress>();
  if (progress.length === 0) {
    return <p className="banner">Cuando termines tu primer entrenamiento, aquí verás cómo avanza cada ejercicio.</p>;
  }
  return (
    <>
      <ul className="row-list">
        {progress.map((entry) => {
          const gain = describeGain(entry, unit);
          return (
            <li key={entry.exercise.id}>
              <button type="button" className="row-card" onClick={() => setShown(entry)}>
                <ExerciseThumb exerciseId={entry.exercise.id} muscle={entry.exercise.muscle} />
                <span className="row-main row-stack">
                  <span className="item-text">{entry.exercise.name}</span>
                  <span className="muted small">
                    Récord {formatPrescription(entry.exercise.measurement, entry.best, unit)}
                    {gain ? ` · ${gain}` : ''}
                  </span>
                </span>
                <Icon name="chevron" />
              </button>
            </li>
          );
        })}
      </ul>
      {shown && <ExerciseHistorySheet progress={shown} unit={unit} onClose={() => setShown(undefined)} />}
    </>
  );
}

const CHART_WIDTH = 300;
const CHART_HEIGHT = 80;
const CHART_PADDING = 6;

/** Línea de la mejor marca de cada sesión, de izquierda (primera) a derecha (última). */
function ProgressChart({ marks }: { marks: ExerciseMark[] }) {
  const scores = marks.map((mark) => mark.score);
  const min = Math.min(...scores);
  const range = Math.max(...scores) - min || 1;
  const points = scores.map((score, index) => {
    const x = CHART_PADDING + (index / (scores.length - 1)) * (CHART_WIDTH - 2 * CHART_PADDING);
    const y = CHART_HEIGHT - CHART_PADDING - ((score - min) / range) * (CHART_HEIGHT - 2 * CHART_PADDING);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg className="progress-chart" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.join(' ')} />
    </svg>
  );
}

function ExerciseHistorySheet({ progress, unit, onClose }: { progress: ExerciseProgress; unit: WeightUnit; onClose: () => void }) {
  const { exercise, marks, best } = progress;
  return (
    <Sheet title={exercise.name} subtitle={`Récord: ${formatPrescription(exercise.measurement, best, unit)}`} onClose={onClose}>
      {marks.length > 1 && <ProgressChart marks={marks} />}
      <ul className="info-list">
        {[...marks].reverse().map((mark) => (
          <li key={mark.at} className="day-exercise">
            <span className="item-text">{formatPrescription(exercise.measurement, mark, unit)}</span>
            <span className="muted small">
              {formatLongDate(mark.at)}
              {mark === best ? ' · récord' : ''}
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
