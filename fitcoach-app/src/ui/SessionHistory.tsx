import type { Session, WeightUnit } from '@fitcore/training/domain/types';
import { formatLongDate } from '@fitcore/training/ui/format';
import { useState } from 'react';
import type { BodyCheck } from '../domain/bodyChecks';
import { SessionReviewSheet } from './SessionReviewSheet';

/** Sesiones que se ven al principio; el resto, con «Ver todas». */
const SHOWN_SESSIONS = 5;

interface SessionHistoryProps {
  history: Session[];
  checks: BodyCheck[];
  unit: WeightUnit;
}

/** «Tu progreso»: las sesiones terminadas, la más reciente primero; cada una se revisa comparada con la anterior. */
export function SessionHistory({ history, checks, unit }: SessionHistoryProps) {
  const [showAll, setShowAll] = useState(false);
  const [reviewing, setReviewing] = useState<Session>();
  const finished = history.filter((session) => session.finishedAt !== undefined).sort((a, b) => b.startedAt - a.startedAt);
  if (finished.length === 0) {
    return <p className="banner">Cuando termines tu primer entrenamiento, aquí verás cada sesión y cómo avanzas.</p>;
  }
  const shown = showAll ? finished : finished.slice(0, SHOWN_SESSIONS);
  return (
    <>
      <ul className="card session-history">
        {shown.map((session) => (
          <li key={session.id} className="session-history-row">
            <span className="row-main row-stack">
              <span className="item-text">{session.name}</span>
              <span className="muted small">{formatLongDate(session.startedAt)}</span>
            </span>
            <button type="button" className="text-button" aria-label={`Revisar ${session.name}`} onClick={() => setReviewing(session)}>
              Revisar
            </button>
          </li>
        ))}
        {finished.length > SHOWN_SESSIONS && (
          <li className="session-history-more">
            <button type="button" className="text-button" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Ver menos' : `Ver todas (${finished.length})`}
            </button>
          </li>
        )}
      </ul>
      {reviewing && <SessionReviewSheet session={reviewing} history={history} checks={checks} unit={unit} onClose={() => setReviewing(undefined)} />}
    </>
  );
}
