import type { Feedback, SessionExercise } from '../domain/types';
import { Icon } from './Icons';

interface ExerciseDoneCardProps {
  item: SessionExercise;
  upcoming?: SessionExercise;
  /** Segundos que quedan antes de pasar solo al siguiente ejercicio. */
  remainingSeconds?: number;
  onRate: (feedback: Feedback) => void;
  onAdvance: () => void;
}

const OPTIONS: { value: Feedback; label: string; detail: string }[] = [
  { value: 'very-easy', label: 'Muy fácil', detail: 'Podrías haber hecho 4 o más repeticiones extra.' },
  { value: 'easy', label: 'Fácil', detail: 'Podrías haber hecho unas 3 repeticiones más.' },
  { value: 'moderate', label: 'Justo', detail: 'Con esfuerzo; podrías haber hecho 1 o 2 repeticiones más.' },
  { value: 'failure', label: 'Al fallo', detail: 'No podrías haber hecho otra con buena técnica.' },
  { value: 'missed', label: 'No llegué', detail: 'No completaste las repeticiones programadas.' },
];

/**
 * Cierre del ejercicio: «Justo» viene propuesto y se puede cambiar. Pasa al siguiente con
 * «Siguiente» o solo al terminar la cuenta.
 */
export function ExerciseDoneCard({ item, upcoming, remainingSeconds, onRate, onAdvance }: ExerciseDoneCardProps) {
  const selected = OPTIONS.find(({ value }) => value === item.feedback);
  return (
    <section className="done-card" aria-label="Ejercicio completado">
      <div className="done-head">
        <p className="section-title">¿Cómo estuvo?</p>
        {upcoming && (
          <button type="button" className="text-button with-icon" onClick={onAdvance}>
            Siguiente{remainingSeconds !== undefined && ` en ${remainingSeconds} s`}
            <Icon name="chevron" />
          </button>
        )}
      </div>
      <div className="rating-options">
        {OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className={item.feedback === value ? 'mini-button is-selected' : 'mini-button'}
            aria-pressed={item.feedback === value}
            onClick={() => onRate(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {selected && <p className="muted small done-hint">{selected.detail}</p>}
      {upcoming && <p className="muted small">A continuación: {upcoming.exercise.name}</p>}
    </section>
  );
}
