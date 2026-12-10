import { isAtMaxWeight } from '../domain/progression';
import { lastDoneSetIndex, MIN_SET_VALUE, nextPendingSetIndex, valueStep } from '../domain/session';
import type { Measurement, SessionExercise, WeightUnit, WorkSet } from '../domain/types';
import { displayWeightStep, fromDisplayWeight, toDisplayWeight } from '../domain/units';
import { formatWeight } from './format';
import { Icon } from './Icons';
import { NumberInput } from './NumberInput';
import { Stepper } from './Stepper';

type SetChange = { weightKg?: number; value?: number };

interface SetTableProps {
  item: SessionExercise;
  previous?: SessionExercise;
  unit: WeightUnit;
  /** La serie en curso tiene el cronómetro corriendo: sus valores ya no se editan. */
  locked: boolean;
  onUpdate: (setIndex: number, change: SetChange) => void;
  /** Desmarca la última serie hecha para corregirla. */
  onUndo: (setIndex: number) => void;
}

/** «40 kg × 8», «12 reps» o «30 s». */
export function describeSet(measurement: Measurement, set: Pick<WorkSet, 'weightKg' | 'value'>, unit: WeightUnit): string {
  if (measurement === 'load') return `${formatWeight(set.weightKg, unit)} × ${set.value}`;
  return measurement === 'time' ? `${set.value} s` : `${set.value} reps`;
}

/**
 * Series del ejercicio: las hechas y las pendientes en filas simples; la actual en una tarjeta
 * con sus controles. Empezar y terminar la serie se hace con el botón fijo de la pantalla.
 */
export function SetTable({ item, previous, unit, locked, onUpdate, onUndo }: SetTableProps) {
  const { exercise } = item;
  const activeIndex = nextPendingSetIndex(item);
  const undoIndex = lastDoneSetIndex(item);
  const done = item.sets.filter((set) => set.done).length;

  return (
    <section className="set-section" aria-label="Series">
      <div className="set-section-head">
        <h2 className="section-title">Series</h2>
        <span className="muted small">
          {done} de {item.sets.length} hechas
        </span>
      </div>
      {item.sets.map((set, index) => {
        const last = previous?.sets[index];
        const lastText = last?.done ? `Última vez: ${describeSet(previous!.exercise.measurement, last, unit)}` : 'Última vez: sin registro';
        if (index === activeIndex) {
          return <ActiveSet key={set.id} item={item} set={set} index={index} unit={unit} lastText={lastText} locked={locked} onUpdate={onUpdate} />;
        }
        const canUndo = set.done && index === undoIndex;
        return (
          <button
            key={set.id}
            type="button"
            className={set.done ? 'set-line is-done' : 'set-line'}
            disabled={!canUndo}
            aria-label={canUndo ? `Desmarcar serie ${index + 1}` : undefined}
            onClick={() => onUndo(index)}
          >
            <span className="set-line-name">Serie {index + 1}</span>
            <span className="muted set-line-detail">{describeSet(exercise.measurement, set, unit)}</span>
            <span className={set.done ? 'set-status is-done' : 'set-status'} aria-hidden="true">
              {set.done && <Icon name="check" />}
            </span>
          </button>
        );
      })}
    </section>
  );
}

interface ActiveSetProps {
  item: SessionExercise;
  set: WorkSet;
  index: number;
  unit: WeightUnit;
  /** Lo hecho en esta serie la sesión anterior, o que aún no hay registro. */
  lastText: string;
  locked: boolean;
  onUpdate: (setIndex: number, change: SetChange) => void;
}

function ActiveSet({ item, set, index, unit, lastText, locked, onUpdate }: ActiveSetProps) {
  const { exercise } = item;
  const valueLabel = exercise.measurement === 'time' ? 'Segundos' : 'Reps';
  const step = valueStep(exercise.measurement);
  const weight = toDisplayWeight(set.weightKg, unit);
  const weightStep = displayWeightStep(exercise, unit);
  const updateWeight = (value: number) => onUpdate(index, { weightKg: fromDisplayWeight(value, unit) });
  const updateValue = (value: number) => onUpdate(index, { value });

  return (
    <div className="set-active">
      <div className="set-active-head">
        <strong className="set-active-title">Serie {index + 1}</strong>
        <span className="muted small">{lastText}</span>
      </div>
      <div className={exercise.measurement === 'load' ? 'set-controls' : 'set-controls is-single'}>
        {exercise.measurement === 'load' && (
          <label className="set-control">
            <span className="muted small">{unit}</span>
            <Stepper
              label={`peso en ${unit}`}
              canDecrement={!locked && set.weightKg > exercise.minWeightKg}
              canIncrement={!locked && !isAtMaxWeight(exercise, set.weightKg)}
              onDecrement={() => updateWeight(weight - weightStep)}
              onIncrement={() => updateWeight(weight + weightStep)}
            >
              <NumberInput value={weight} label={`Peso en ${unit}`} decimal className="stepper-input" disabled={locked} onCommit={updateWeight} />
            </Stepper>
          </label>
        )}
        <label className="set-control">
          <span className="muted small">{valueLabel}</span>
          <Stepper
            label={valueLabel.toLowerCase()}
            canDecrement={!locked && set.value - step >= MIN_SET_VALUE}
            canIncrement={!locked}
            onDecrement={() => updateValue(set.value - step)}
            onIncrement={() => updateValue(set.value + step)}
          >
            <NumberInput value={set.value} label={valueLabel} decimal={false} className="stepper-input" disabled={locked} onCommit={updateValue} />
          </Stepper>
        </label>
      </div>
    </div>
  );
}
