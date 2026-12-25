import { isAtMaxWeight } from '../domain/progression';
import { lastDoneSetIndex, MIN_SET_VALUE, nextPendingSetIndex, valueUnit } from '../domain/session';
import type { SessionExercise, WeightUnit, WorkSet } from '../domain/types';
import { displayWeightStep, fromDisplayWeight, toDisplayWeight } from '../domain/units';
import { formatClock, formatPrescription } from './format';
import { Icon } from '@fitcore/brand/Icons';
import { NumberInput } from './NumberInput';
import { Stepper } from './Stepper';

type SetChange = { weightKg?: number; value?: number };

interface SetTableProps {
  item: SessionExercise;
  previous?: SessionExercise;
  unit: WeightUnit;
  /** La serie en curso tiene el cronómetro corriendo: sus valores ya no se editan. */
  locked: boolean;
  /** Tiempo que lleva la serie actual desde ▶; sin valor si no se ha empezado. */
  runningMs?: number;
  onUpdate: (setIndex: number, change: SetChange) => void;
  /** Desmarca la última serie hecha para corregirla. */
  onUndo: (setIndex: number) => void;
  /** Marca de una vez todas las series pendientes; sin valor cuando no se puede (en pausa). */
  onCompleteAll?: () => void;
}

/**
 * Series del ejercicio: las hechas y las pendientes en filas simples; la actual en una tarjeta
 * con sus controles. Empezar y terminar la serie se hace con el botón fijo de la pantalla.
 */
export function SetTable({ item, previous, unit, locked, runningMs, onUpdate, onUndo, onCompleteAll }: SetTableProps) {
  const { exercise } = item;
  const activeIndex = nextPendingSetIndex(item);
  const undoIndex = lastDoneSetIndex(item);
  const done = item.sets.filter((set) => set.done).length;

  return (
    <section className="set-section" aria-label="Series">
      <div className="set-section-head">
        <h2 className="section-title">
          Series <span className="muted small">{done}/{item.sets.length}</span>
        </h2>
        {activeIndex !== -1 && onCompleteAll && (
          <button type="button" className="text-button with-icon" onClick={onCompleteAll}>
            <Icon name="check" />
            Completar todas
          </button>
        )}
      </div>
      {item.sets.map((set, index) => {
        const last = previous?.sets[index];
        const lastText = last?.done ? `Última vez: ${formatPrescription(previous!.exercise.measurement, last, unit)}` : 'Última vez: sin registro';
        if (index === activeIndex) {
          return (
            <ActiveSet key={set.id} item={item} set={set} index={index} unit={unit} lastText={lastText} locked={locked} runningMs={runningMs} onUpdate={onUpdate} />
          );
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
            <span className="muted set-line-detail">{formatPrescription(exercise.measurement, set, unit)}</span>
            {set.durationMs !== undefined && <span className="muted small set-line-time">{formatClock(set.durationMs)}</span>}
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
  runningMs?: number;
  onUpdate: (setIndex: number, change: SetChange) => void;
}

function ActiveSet({ item, set, index, unit, lastText, locked, runningMs, onUpdate }: ActiveSetProps) {
  const { exercise } = item;
  const { label: valueLabel, step, factor } = valueUnit(exercise);
  const weight = toDisplayWeight(set.weightKg, unit);
  const weightStep = displayWeightStep(exercise, unit);
  const updateWeight = (value: number) => onUpdate(index, { weightKg: fromDisplayWeight(value, unit) });
  const updateValue = (value: number) => onUpdate(index, { value });
  /** Lo escrito va en la unidad mostrada (p. ej. minutos) y se guarda en repeticiones o segundos. */
  const commitShown = (shown: number) => updateValue(shown * factor);

  return (
    <div className="set-active">
      <div className="set-active-head">
        <strong className="set-active-title">Serie {index + 1}</strong>
        {runningMs === undefined ? (
          <span className="muted small">{lastText}</span>
        ) : (
          <span className="set-running" role="timer">
            En curso · {formatClock(runningMs)}
          </span>
        )}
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
            <NumberInput value={set.value / factor} label={valueLabel} decimal={false} className="stepper-input" disabled={locked} onCommit={commitShown} />
          </Stepper>
        </label>
      </div>
    </div>
  );
}
