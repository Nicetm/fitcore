import { MIN_SET_VALUE, valueUnit } from '../domain/session';
import type { Feedback, SessionExercise, WeightUnit } from '../domain/types';
import { useHumanCoach } from './coach';
import { formatWeight } from './format';
import { FEEDBACK_LABELS } from './labels';
import { Icon } from '@fitcore/brand/Icons';
import { Stepper } from './Stepper';

interface ExerciseDoneCardProps {
  item: SessionExercise;
  upcoming?: SessionExercise;
  /** Segundos que quedan antes de pasar solo al siguiente ejercicio. */
  remainingSeconds?: number;
  unit: WeightUnit;
  onRate: (feedback: Feedback) => void;
  /** Con «No llegué»: lo que realmente hizo en la serie `setIndex`. */
  onCorrect: (setIndex: number, value: number) => void;
  onAdvance: () => void;
}

const OPTIONS: { value: Feedback; label: string; detail: string }[] = [
  { value: 'very-easy', label: FEEDBACK_LABELS['very-easy'], detail: 'Podrías haber hecho 4 o más repeticiones extra.' },
  { value: 'easy', label: FEEDBACK_LABELS.easy, detail: 'Podrías haber hecho unas 3 repeticiones más.' },
  { value: 'moderate', label: FEEDBACK_LABELS.moderate, detail: 'Con esfuerzo; podrías haber hecho 1 o 2 repeticiones más.' },
  { value: 'failure', label: FEEDBACK_LABELS.failure, detail: 'No podrías haber hecho otra con buena técnica.' },
  { value: 'missed', label: FEEDBACK_LABELS.missed, detail: 'No completaste las repeticiones programadas.' },
];

/**
 * Cierre del ejercicio: «Justo» viene propuesto y se puede cambiar. Pasa al siguiente con
 * «Siguiente» o solo al terminar la cuenta.
 */
export function ExerciseDoneCard({ item, upcoming, remainingSeconds, unit, onRate, onCorrect, onAdvance }: ExerciseDoneCardProps) {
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
      {item.feedback === 'missed' && <MissedSets item={item} unit={unit} onCorrect={onCorrect} />}
      {upcoming && <p className="muted small">A continuación: {upcoming.exercise.name}</p>}
    </section>
  );
}

/** Pregunta de «No llegué» según la unidad del ejercicio. */
const MISSED_QUESTION: Record<string, string> = {
  reps: '¿Cuántas repeticiones hiciste en cada serie?',
  s: '¿Cuántos segundos aguantaste en cada serie?',
  min: '¿Cuántos minutos hiciste?',
};

interface MissedSetsProps {
  item: SessionExercise;
  unit: WeightUnit;
  onCorrect: (setIndex: number, value: number) => void;
}

/**
 * «No llegué»: cuántas hizo en cada serie. Parten en lo programado y solo bajan hasta 1; la cuenta para
 * pasar al siguiente ejercicio se detiene mientras tanto.
 */
function MissedSets({ item, unit, onCorrect }: MissedSetsProps) {
  const humanCoach = useHumanCoach();
  const { exercise } = item;
  const { step, factor, short: unitLabel } = valueUnit(exercise);
  return (
    <div className="missed-sets">
      <p className="item-text">{MISSED_QUESTION[unitLabel]}</p>
      {item.sets.map((set, index) => {
        const top = item.planned?.value ?? set.value;
        return (
          <div key={set.id} className="missed-set">
            <span className="muted small">
              Serie {index + 1}
              {exercise.measurement === 'load' && ` · ${formatWeight(set.weightKg, unit)}`}
            </span>
            <Stepper
              label={`${unitLabel} de la serie ${index + 1}`}
              canDecrement={set.value - step >= MIN_SET_VALUE}
              canIncrement={set.value + step <= top}
              onDecrement={() => onCorrect(index, set.value - step)}
              onIncrement={() => onCorrect(index, set.value + step)}
            >
              <span className="stepper-input">
                {set.value / factor} {unitLabel}
              </span>
            </Stepper>
          </div>
        );
      })}
      <p className="muted small">
        {humanCoach ? 'Lo que anotes aquí lo ve tu coach y define' : 'Lo que anotes aquí define'} lo que te toca la próxima vez.
      </p>
    </div>
  );
}
