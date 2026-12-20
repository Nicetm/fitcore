import { PREPARE_SECONDS } from '../domain/session';
import type { SetTimer } from '../domain/types';
import { formatClock } from './format';
import { ProgressRing } from './ProgressRing';

interface SetTimerBarProps {
  timer: SetTimer;
  exerciseName: string;
  now: number;
  onStartNow: () => void;
  onFinishNow: () => void;
}

export function SetTimerBar({ timer, exerciseName, now, onStartNow, onFinishNow }: SetTimerBarProps) {
  const preparing = now < timer.workStartsAt;
  const remaining = preparing ? timer.workStartsAt - now : Math.max(0, timer.endsAt - now);
  const total = preparing ? PREPARE_SECONDS * 1000 : timer.endsAt - timer.workStartsAt;

  return (
    <div className={preparing ? 'rest-bar is-preparing' : 'rest-bar'} role="timer">
      <ProgressRing progress={remaining / total} size={46} stroke={5} />
      <div className="rest-text">
        <span className="eyebrow">{preparing ? 'Prepárate' : `${exerciseName} · serie ${timer.setIndex + 1}`}</span>
        <strong className="rest-clock">{formatClock(remaining)}</strong>
      </div>
      {preparing ? (
        <button type="button" className="mini-button mini-primary" onClick={onStartNow}>
          Comenzar ya
        </button>
      ) : (
        <button type="button" className="mini-button mini-primary" onClick={onFinishNow}>
          Terminar
        </button>
      )}
    </div>
  );
}
