import type { RestState } from '../domain/types';
import { formatClock } from './format';
import { ProgressRing } from './ProgressRing';

interface RestBarProps {
  rest: RestState;
  now: number;
  onAdjust: (seconds: number) => void;
  onSkip: () => void;
}

const REST_ADJUST_SECONDS = 15;

export function RestBar({ rest, now, onAdjust, onSkip }: RestBarProps) {
  const remaining = Math.max(0, rest.endsAt - now);
  const total = rest.endsAt - rest.startedAt;

  return (
    <div className="rest-bar" role="timer">
      <ProgressRing progress={remaining / total} size={46} stroke={5} />
      <div className="rest-text">
        <span className="eyebrow">Descanso</span>
        <strong className="rest-clock">{formatClock(remaining)}</strong>
      </div>
      <button type="button" className="mini-button" onClick={() => onAdjust(-REST_ADJUST_SECONDS)}>
        −15
      </button>
      <button type="button" className="mini-button" onClick={() => onAdjust(REST_ADJUST_SECONDS)}>
        +15
      </button>
      <button type="button" className="mini-button mini-primary" onClick={onSkip}>
        Saltar
      </button>
    </div>
  );
}
