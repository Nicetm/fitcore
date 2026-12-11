import { nextTrainingDay, sessionsInWeekOf } from '../domain/history';
import { compareTrend, lastPerformed, nextPrescription, progressionReason } from '../domain/progression';
import { activeDuration, countSets, sessionVolumeKg } from '../domain/session';
import { findPersonalRecords } from '../domain/strength';
import type { Session, WeightUnit } from '../domain/types';
import { formatClock, formatPrescription, formatShortDate, formatVolume } from './format';
import { ActionButton } from './ActionButton';
import { Icon } from './Icons';
import { PROGRESSION_TEXT } from './labels';
import { NextVisit } from './NextVisit';
import { ProgressRing } from './ProgressRing';
import { Stat } from './Stat';
import { TrendMark } from './TrendMark';

interface SummaryScreenProps {
  session: Session;
  finishedAt: number;
  history: Session[];
  /** Sesiones por semana acordadas con el trainer, si ya hay evaluación. */
  weeklyTarget: number | null;
  /** Rutina que sigue en el plan, para el «Nos vemos». */
  nextRoutineName?: string;
  unit: WeightUnit;
  onDone: () => void;
}

export function SummaryScreen({ session, finishedAt, history, weeklyTarget, nextRoutineName, unit, onDone }: SummaryScreenProps) {
  const sets = countSets(session);
  const weekCount = sessionsInWeekOf(history, session.startedAt).length + 1;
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
        {nextRoutineName && <NextVisit day={nextTrainingDay(finishedAt, weekCount, weeklyTarget)} routineName={nextRoutineName} now={finishedAt} />}
      </header>

      <div className="stats">
        <Stat icon="clock" value={formatClock(activeDuration(session, finishedAt))} label="duración" />
        <Stat icon="dumbbell" value={formatVolume(sessionVolumeKg(session), unit)} label={`${unit} volumen`} />
        <Stat icon="check" value={`${sets.done}/${sets.total}`} label="series" />
      </div>

      {records.map((record) => (
        <section key={record.exerciseId} className="record">
          <span className="medal" aria-hidden="true">
            <Icon name="star" size="md" />
          </span>
          <div>
            <p className="eyebrow">Nuevo récord personal</p>
            <strong className="item-text">
              {record.name} · {formatPrescription('load', record.set, unit)}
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
                <strong className="with-icon">
                  <TrendMark trend={trend} />
                  {formatPrescription(item.exercise.measurement, next, unit)}
                </strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="summary-done">
        <ActionButton icon="check" label="Listo" onClick={onDone} />
      </div>
    </div>
  );
}
