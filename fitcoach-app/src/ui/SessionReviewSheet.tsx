import { findLastPerformance } from '@fitcore/training/domain/history';
import { compareTrend, lastPerformed } from '@fitcore/training/domain/progression';
import { activeDuration, countSets, sessionVolumeKg } from '@fitcore/training/domain/session';
import type { Session, SessionExercise, WeightUnit } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useSessionKcal } from '@fitcore/training/ui/calories';
import { formatClock, formatLongDate, formatNumber, formatPrescription, formatShortDate, formatVolume } from '@fitcore/training/ui/format';
import { FEEDBACK_LABELS } from '@fitcore/training/ui/labels';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { Stat } from '@fitcore/training/ui/Stat';
import { TrendMark } from '@fitcore/training/ui/TrendMark';
import { BODY_MEASURE_LABELS, BODY_MEASURES, type BodyCheck } from '../domain/bodyChecks';

interface SessionReviewSheetProps {
  session: Session;
  history: Session[];
  checks: BodyCheck[];
  unit: WeightUnit;
  onClose: () => void;
}

/**
 * Revisión de una sesión: lo que tomó y gastó, el peso y las medidas del control de esa fecha comparados con el anterior,
 * y cada ejercicio comparado con la vez anterior que se hizo, con su calificación.
 */
export function SessionReviewSheet({ session, history, checks, unit, onClose }: SessionReviewSheetProps) {
  const kcal = useSessionKcal();
  const sets = countSets(session);
  // Lo hecho antes de esta sesión, del más antiguo al más reciente (así lo recorre `findLastPerformance`).
  const earlier = history.filter((other) => other.startedAt < session.startedAt).sort((a, b) => a.startedAt - b.startedAt);
  return (
    <Sheet eyebrow={formatLongDate(session.startedAt)} title={session.name} onClose={onClose}>
      <div className="stats stats-2">
        <Stat icon="clock" value={formatClock(activeDuration(session, session.finishedAt ?? session.startedAt))} label="duración" />
        <Stat icon="check" value={`${sets.done}/${sets.total}`} label="series" />
        <Stat icon="dumbbell" value={formatVolume(sessionVolumeKg(session), unit)} label={`${unit} volumen`} />
        {kcal && <Stat icon="flame" value={kcal(session)} label="kcal" />}
      </div>

      <h3 className="eyebrow sheet-label">Peso y medidas</h3>
      <BodyChange checks={checks} until={session.finishedAt ?? session.startedAt} />

      <h3 className="eyebrow sheet-label">Ejercicios</h3>
      <ul className="info-list">
        {session.exercises.map((item) => (
          <ExerciseChange key={item.slotId} item={item} previous={findLastPerformance(earlier, item.exercise.id)} unit={unit} />
        ))}
      </ul>

      <div className="sheet-actions">
        <ActionButton icon="check" label="Cerrar" variant="ghost" onClick={onClose} />
      </div>
    </Sheet>
  );
}

/** El control más reciente hasta la sesión, comparado con el anterior: si subió o bajó de peso y cada medida que cambió. */
function BodyChange({ checks, until }: { checks: BodyCheck[]; until: number }) {
  const upTo = checks.filter((check) => check.at <= until).sort((a, b) => a.at - b.at);
  const current = upTo.at(-1);
  if (!current) return <p className="muted small">No habías registrado un control antes de esta sesión.</p>;
  const previous = upTo.at(-2);
  const measures = previous
    ? BODY_MEASURES.flatMap((measure) => {
        const now = current[measure];
        const before = previous[measure];
        return now !== undefined && before !== undefined && now !== before ? [{ measure, now, before }] : [];
      })
    : [];
  return (
    <ul className="info-list">
      <li className="day-exercise">
        <span className="item-text">{formatNumber(current.weightKg)} kg</span>
        <span className="muted small">
          {previous ? `${weightChange(current.weightKg - previous.weightKg)} desde el control del ${formatShortDate(previous.at).toLowerCase()}` : 'Tu primer control'}
        </span>
      </li>
      {measures.map(({ measure, now, before }) => (
        <li key={measure} className="day-exercise">
          <span className="item-text">{BODY_MEASURE_LABELS[measure]}</span>
          <span className="muted small">
            {formatNumber(before)} → {formatNumber(now)} cm
          </span>
        </li>
      ))}
    </ul>
  );
}

function weightChange(differenceKg: number): string {
  if (differenceKg === 0) return 'Mantuviste el peso';
  return `${differenceKg < 0 ? 'Bajaste' : 'Subiste'} ${formatNumber(Math.abs(differenceKg))} kg`;
}

/** «22,5 kg × 8 · antes 20 kg × 8 · Justo», con la flecha de si subió, se mantuvo o bajó. */
function ExerciseChange({ item, previous, unit }: { item: SessionExercise; previous?: SessionExercise; unit: WeightUnit }) {
  const { measurement } = item.exercise;
  const performed = lastPerformed(item);
  const before = previous && lastPerformed(previous);
  const details = performed
    ? [
        formatPrescription(measurement, performed, unit),
        before ? `antes ${formatPrescription(measurement, before, unit)}` : 'primera vez',
        ...(item.feedback ? [FEEDBACK_LABELS[item.feedback]] : []),
      ]
    : ['No lo hiciste'];
  return (
    <li className="day-exercise">
      <span className="item-text with-icon">
        {item.exercise.name}
        {performed && before && <TrendMark trend={compareTrend(before, performed)} />}
      </span>
      <span className="muted small">{details.join(' · ')}</span>
    </li>
  );
}
