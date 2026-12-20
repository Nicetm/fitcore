import type { RestState } from '../domain/types';
import { formatClock } from './format';
import { ProgressRing } from './ProgressRing';

interface RestBarProps {
  rest: RestState;
  /** Número de la serie que parte sola al terminar el descanso. */
  nextSet: number;
  now: number;
  onAdjust: (seconds: number) => void;
  onSkip: () => void;
}

const REST_ADJUST_SECONDS = 15;

export function RestBar({ rest, nextSet, now, onAdjust, onSkip }: RestBarProps) {
  const remaining = Math.max(0, rest.endsAt - now);
  const total = rest.endsAt - rest.startedAt;

  return (
    <div className="rest-bar rest-bar-stacked" role="timer">
      <ProgressRing progress={remaining / total} size={46} stroke={5} />
      <div className="rest-text">
        <span className="eyebrow">Descanso · la serie {nextSet} comienza en</span>
        <strong className="rest-clock">{formatClock(remaining)}</strong>
      </div>
      <div className="rest-actions">
        <button type="button" className="mini-button" onClick={() => onAdjust(-REST_ADJUST_SECONDS)}>
          −15 s
        </button>
        <button type="button" className="mini-button" onClick={() => onAdjust(REST_ADJUST_SECONDS)}>
          +15 s
        </button>
        <button type="button" className="mini-button mini-primary" onClick={onSkip}>
          Comenzar ya
        </button>
      </div>
    </div>
  );
}
