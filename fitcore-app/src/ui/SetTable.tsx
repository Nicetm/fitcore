import { isAtMaxWeight } from '../domain/progression';
import { canToggleSet, MIN_SET_VALUE, nextPendingSetIndex, valueStep } from '../domain/session';
import type { SessionExercise, WeightUnit, WorkSet } from '../domain/types';
import { displayWeightStep, fromDisplayWeight, toDisplayWeight } from '../domain/units';
import { formatNumber } from './format';
import { NumberInput } from './NumberInput';
import { Stepper } from './Stepper';

/** Cronómetro de la serie por tiempo en curso. */
export interface RunningSet {
  setIndex: number;
  phase: 'prepare' | 'work';
  remainingSeconds: number;
}

type SetChange = { weightKg?: number; value?: number };

interface SetTableProps {
  item: SessionExercise;
  previous?: SessionExercise;
  unit: WeightUnit;
  running?: RunningSet;
  /** Serie de repeticiones iniciada con ▶ y pendiente de terminar. */
  startedSetIndex?: number;
  onUpdate: (setIndex: number, change: SetChange) => void;
  onToggle: (setIndex: number) => void;
  onStartSet: (setIndex: number) => void;
  onStartTimer: (setIndex: number) => void;
}

const CHECK_ICON = <path d="M3 8.5 L6.5 12 L13 4.5" />;
const PLAY_ICON = <path className="play" d="M5 3.5 L12.5 8 L5 12.5 Z" />;

/**
 * Tabla de series (serie · anterior · carga · reps · ✓). Solo la serie en curso es editable,
 * con −/+ dentro de su celda; para corregir una hecha se desmarca la última.
 */
export function SetTable({ item, previous, unit, running, startedSetIndex, onUpdate, onToggle, onStartSet, onStartTimer }: SetTableProps) {
  const { exercise } = item;
  const hasLoad = exercise.measurement === 'load';
  const activeIndex = nextPendingSetIndex(item);
  const valueLabel = exercise.measurement === 'time' ? 'Seg' : 'Reps';
  const weightStep = displayWeightStep(exercise, unit);
  const step = valueStep(exercise.measurement);

  const describePrevious = (set: WorkSet | undefined) => {
    if (!set?.done) return '—';
    return hasLoad ? `${formatNumber(toDisplayWeight(set.weightKg, unit))} × ${set.value}` : `${set.value}`;
  };

  /** Pendiente: ▶ para empezar. En curso: ✓ para terminar (o cuenta regresiva si es por tiempo). Hecha: ✓ lleno. */
  const actionButton = (set: WorkSet, index: number) => {
    const isRunning = running?.setIndex === index;
    const isStarted = startedSetIndex === index && !set.done;
    const isTimed = exercise.measurement === 'time';
    const showPlay = !set.done && !isStarted && !isRunning;
    const className = [
      'check',
      (set.done || isRunning) && 'is-on',
      isStarted && 'is-started',
      isRunning && running.phase === 'prepare' && 'is-preparing',
    ]
      .filter(Boolean)
      .join(' ');

    const handleClick = () => {
      if (set.done || isStarted || (isRunning && running.phase === 'work')) onToggle(index);
      else if (isTimed) onStartTimer(index);
      else onStartSet(index);
    };

    return (
      <button
        type="button"
        className={className}
        disabled={!canToggleSet(item, index)}
        aria-pressed={set.done}
        aria-label={`${showPlay ? 'Iniciar' : set.done ? 'Desmarcar' : 'Terminar'} serie ${index + 1}`}
        onClick={handleClick}
      >
        {isRunning ? (
          <span className="check-countdown">{running.remainingSeconds}</span>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            {showPlay ? PLAY_ICON : CHECK_ICON}
          </svg>
        )}
      </button>
    );
  };

  const weightCell = (set: WorkSet, index: number, editable: boolean) => {
    const weight = toDisplayWeight(set.weightKg, unit);
    if (!editable) return <span className="cell">{formatNumber(weight)}</span>;
    const update = (value: number) => onUpdate(index, { weightKg: fromDisplayWeight(value, unit) });
    return (
      <Stepper
        label={`peso en ${unit}`}
        canDecrement={set.weightKg > exercise.minWeightKg}
        canIncrement={!isAtMaxWeight(exercise, set.weightKg)}
        onDecrement={() => update(weight - weightStep)}
        onIncrement={() => update(weight + weightStep)}
      >
        <NumberInput value={weight} label={`Peso en ${unit}`} decimal className="stepper-input" onCommit={update} />
      </Stepper>
    );
  };

  const valueCell = (set: WorkSet, index: number, editable: boolean) => {
    if (!editable) return <span className="cell">{set.value}</span>;
    const update = (value: number) => onUpdate(index, { value });
    return (
      <Stepper
        label={valueLabel.toLowerCase()}
        canDecrement={set.value - step >= MIN_SET_VALUE}
        canIncrement
        onDecrement={() => update(set.value - step)}
        onIncrement={() => update(set.value + step)}
      >
        <NumberInput value={set.value} label={valueLabel} decimal={false} className="stepper-input" onCommit={update} />
      </Stepper>
    );
  };

  return (
    <div className={hasLoad ? 'set-table' : 'set-table no-load'} role="table" aria-label="Series">
      <div className="set-row set-head" role="row">
        <span role="columnheader">Serie</span>
        <span role="columnheader">Anterior</span>
        {hasLoad && <span role="columnheader">{unit}</span>}
        <span role="columnheader">{valueLabel}</span>
        <span role="columnheader" />
      </div>
      {item.sets.map((set, index) => {
        const isActive = index === activeIndex && running?.setIndex !== index;
        const className = ['set-row', set.done && 'is-done', index === activeIndex && 'is-active'].filter(Boolean).join(' ');
        return (
          <div key={set.id} className={className} role="row">
            <span className="set-number">{index + 1}</span>
            <span className="set-previous">{describePrevious(previous?.sets[index])}</span>
            {hasLoad && weightCell(set, index, isActive)}
            {valueCell(set, index, isActive)}
            {actionButton(set, index)}
          </div>
        );
      })}
    </div>
  );
}
