import { sessionsInWeekOf } from '../domain/history';
import { compareTrend, lastPerformed, nextPrescription, progressionReason } from '../domain/progression';
import { countSets, sessionVolumeKg } from '../domain/session';
import { findPersonalRecords } from '../domain/strength';
import type { Session, WeightUnit } from '../domain/types';
import { formatPrescription, formatShortDate, formatVolume, formatWeight } from './format';
import { PROGRESSION_TEXT } from './labels';
import { ProgressRing } from './ProgressRing';
import { TrendMark } from './TrendMark';

interface SummaryScreenProps {
  session: Session;
  finishedAt: number;
  history: Session[];
  /** Sesiones por semana acordadas con el trainer, si ya hay evaluación. */
  weeklyTarget: number | null;
  unit: WeightUnit;
  onDone: () => void;
}

export function SummaryScreen({ session, finishedAt, history, weeklyTarget, unit, onDone }: SummaryScreenProps) {
  const sets = countSets(session);
  const weekCount = sessionsInWeekOf(history, session.startedAt).length + 1;
  const minutes = Math.max(1, Math.round((finishedAt - session.startedAt) / 60000));
  const records = findPersonalRecords(session, history);
  const adjustments = session.exercises.flatMap((item) => {
    const performed = lastPerformed(item);
    const next = nextPrescription(item, item.feedback);
    return performed && next
      ? [{ item, next, trend: compareTrend(performed, next), reason: PROGRESSION_TEXT[progressionReason(item, item.feedback)] }]
      : [];
  });

  return (
    <div className="screen summary">
      <header className="summary-header">
        <p className="eyebrow">
          {formatShortDate(session.startedAt)} · {session.name}
        </p>
        <h1 className="title">Sesión completada</h1>
        <ProgressRing progress={weeklyTarget ? weekCount / weeklyTarget : 1} size={150} stroke={12}>
          <strong className="ring-number">
            {weekCount}
            {weeklyTarget !== null && `/${weeklyTarget}`}
          </strong>
          <span className="muted small">esta semana</span>
        </ProgressRing>
      </header>

      <div className="stats">
        <div className="stat">
          <strong className="stat-value">{minutes}'</strong>
          <span className="stat-label">duración</span>
        </div>
        <div className="stat">
          <strong className="stat-value">{formatVolume(sessionVolumeKg(session), unit)}</strong>
          <span className="stat-label">{unit} volumen</span>
        </div>
        <div className="stat">
          <strong className="stat-value">
            {sets.done}/{sets.total}
          </strong>
          <span className="stat-label">series</span>
        </div>
      </div>

      {records.map((record) => (
        <section key={record.exerciseId} className="record">
          <span className="medal" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 22 22">
              <path d="M11 2 L13.6 7.6 L19.6 8.3 L15.1 12.4 L16.3 18.4 L11 15.4 L5.7 18.4 L6.9 12.4 L2.4 8.3 L8.4 7.6 Z" />
            </svg>
          </span>
          <div>
            <p className="eyebrow">Nuevo récord personal</p>
            <strong className="item-text">
              {record.name} · {formatWeight(record.set.weightKg, unit)} × {record.set.value}
            </strong>
          </div>
        </section>
      ))}

      {adjustments.length > 0 && (
        <section className="card">
          <h2 className="section-title">Próxima sesión</h2>
          <ul className="adjustments">
            {adjustments.map(({ item, next, trend, reason }) => (
              <li key={item.exercise.id} className="adjustment">
                <span className="adjustment-text">
                  {item.exercise.name}
                  <span className="muted small">{reason}</span>
                </span>
                <strong>
                  <TrendMark trend={trend} /> {formatPrescription(item.exercise.measurement, next, unit)}
                </strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" className="button button-primary button-block summary-done" onClick={onDone}>
        Listo
      </button>
    </div>
  );
}
