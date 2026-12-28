import { Icon } from '@fitcore/brand/Icons';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { formatLongDate, parseDecimal } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { TrendMark } from '@fitcore/training/ui/TrendMark';
import { useState } from 'react';
import { HeaderMenu, type MenuOption } from './HeaderMenu';
import { LineChart } from './LineChart';
import { NumberField } from './NumberField';
import {
  BODY_MEASURE_EXAMPLES,
  BODY_MEASURE_LABELS,
  BODY_MEASURES,
  nextCheckAt,
  sortChecks,
  WEIGHT_EXAMPLES_KG,
  type BodyCheck,
  type BodyMeasure,
} from '../domain/bodyChecks';
import type { Sex } from '../domain/types';

const MIN_WEIGHT_KG = 30;
const MAX_WEIGHT_KG = 300;
const MIN_MEASURE_CM = 10;
const MAX_MEASURE_CM = 250;
const MEASURE_STEP_CM = 0.5;
const WEIGHT_STEP_KG = 0.5;

function number(value: number): string {
  return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}

/** Lo que se anota en cada control: el peso y las medidas. */
type Metric = BodyMeasure | 'weightKg';

/** Una fila de la tabla: las medidas de cada lado del cuerpo van juntas (izquierda · derecha). */
interface MeasureRow {
  label: string;
  metrics: Metric[];
  unit: string;
}

const WEIGHT_ROW: MeasureRow = { label: 'Peso', metrics: ['weightKg'], unit: 'kg' };
const MEASURE_ROWS: MeasureRow[] = [
  { label: 'Cuello', metrics: ['neckCm'], unit: 'cm' },
  { label: 'Hombros', metrics: ['shouldersCm'], unit: 'cm' },
  { label: 'Pecho', metrics: ['chestCm'], unit: 'cm' },
  { label: 'Espalda', metrics: ['backCm'], unit: 'cm' },
  { label: 'Cintura', metrics: ['waistCm'], unit: 'cm' },
  { label: 'Cadera', metrics: ['hipCm'], unit: 'cm' },
  { label: 'Bíceps', metrics: ['armLeftCm', 'armRightCm'], unit: 'cm' },
  { label: 'Antebrazo', metrics: ['forearmLeftCm', 'forearmRightCm'], unit: 'cm' },
  { label: 'Muslo', metrics: ['thighLeftCm', 'thighRightCm'], unit: 'cm' },
  { label: 'Gemelo', metrics: ['calfLeftCm', 'calfRightCm'], unit: 'cm' },
];
/** En las filas con dos medidas, de qué lado es cada una: abreviado en la tabla y completo en el gráfico. */
const SIDES = ['izq.', 'der.'];
const SIDE_NAMES = ['Lado izquierdo', 'Lado derecho'];

/** El valor con su unidad y, si cambió desde el control anterior, una flecha con cuánto subió o bajó: «27,5 cm ↓ 1 cm». */
function Measured({ current, previous, unit }: { current: number; previous: number | undefined; unit: string }) {
  const difference = previous === undefined ? 0 : current - previous;
  return (
    <span className="measure-value">
      {number(current)} {unit}
      {difference !== 0 && (
        <span className="measure-change">
          <TrendMark trend={difference > 0 ? 'up' : 'down'} />
          {number(Math.abs(difference))} {unit}
        </span>
      )}
    </span>
  );
}

/** Los valores de una fila en un control, uno por lado, cada uno con su cambio desde el control anterior. */
function MeasureValues({ row, check, previous }: { row: MeasureRow; check: BodyCheck; previous: BodyCheck | undefined }) {
  return (
    <span className="small measure-sides">
      {row.metrics.map((metric, index) => {
        const value = check[metric];
        return (
          <span key={metric} className="measure-value">
            {row.metrics.length > 1 && <span className="muted">{SIDES[index]}</span>}
            {value === undefined ? '—' : <Measured current={value} previous={previous?.[metric]} unit={row.unit} />}
          </span>
        );
      })}
    </span>
  );
}

/** Tabla con las medidas anotadas en un control, cada una con su cambio; con `onSelect`, cada fila abre su gráfico. */
function MeasureTable({ last, previous, onSelect }: { last: BodyCheck; previous: BodyCheck | undefined; onSelect?: (row: MeasureRow) => void }) {
  const rows = MEASURE_ROWS.filter(({ metrics }) => metrics.some((metric) => last[metric] !== undefined));
  if (rows.length === 0) return <span className="muted small">Aún no has ingresado tus medidas.</span>;
  return (
    <div className="measure-table">
      {rows.map((row) => {
        const content = (
          <>
            <span className="muted small">{row.label}</span>
            <MeasureValues row={row} check={last} previous={previous} />
          </>
        );
        return onSelect ? (
          <button key={row.label} type="button" className="measure-row" onClick={() => onSelect(row)}>
            {content}
          </button>
        ) : (
          <div key={row.label} className="measure-row">
            {content}
          </div>
        );
      })}
    </div>
  );
}

/** El progreso de una fila en todos los controles: el gráfico de líneas y, debajo, cada control con su cambio. */
function MeasureChartSheet({ row, checks, onClose }: { row: MeasureRow; checks: BodyCheck[]; onClose: () => void }) {
  const series = row.metrics.map((metric, index) => ({
    label: row.metrics.length > 1 ? SIDE_NAMES[index] : row.label,
    points: checks.flatMap((check) => {
      const value = check[metric];
      return value === undefined ? [] : [{ at: check.at, value }];
    }),
  }));
  const measured = checks
    .map((check, index) => ({ check, previous: checks[index - 1] }))
    .filter(({ check }) => row.metrics.some((metric) => check[metric] !== undefined))
    .reverse();
  return (
    <Sheet title={row.label} subtitle="Cómo ha cambiado en cada control." onClose={onClose}>
      {series.some(({ points }) => points.length > 1) ? (
        <LineChart series={series.filter(({ points }) => points.length > 0)} unit={row.unit} />
      ) : (
        <p className="muted small spaced">Con dos controles que la incluyan verás aquí la línea de tu progreso.</p>
      )}
      <div className="measure-table">
        {measured.map(({ check, previous }) => (
          <div key={check.at} className="measure-row">
            <span className="muted small">{formatLongDate(check.at)}</span>
            <MeasureValues row={row} check={check} previous={previous} />
          </div>
        ))}
      </div>
    </Sheet>
  );
}

interface BodyCheckCardProps {
  checks: BodyCheck[];
  now: number;
  /** Peso del perfil, para partir el formulario. */
  weightKg: number;
  sex: Sex;
  onSave: (check: BodyCheck) => void;
}

/** Control cada 4 semanas: el último registrado con su cambio, cuándo toca el próximo y el formulario para anotarlo. */
export function BodyCheckCard({ checks, now, weightKg, sex, onSave }: BodyCheckCardProps) {
  const [editing, setEditing] = useState(false);
  const [showingAll, setShowingAll] = useState(false);
  const [charting, setCharting] = useState<MeasureRow>();
  const sorted = sortChecks(checks);
  const last = sorted.at(-1);
  const previous = sorted.at(-2);
  const due = nextCheckAt(checks, now);
  const isDue = due <= now;
  const nextText = isDue ? 'Te toca registrar tu control hoy.' : `Próximo control: ${formatLongDate(due).toLowerCase()}`;
  const menuOptions: MenuOption[] = [
    { icon: 'plus', label: 'Registrar control', onSelect: () => setEditing(true) },
    ...(sorted.length > 1 ? [{ icon: 'calendar' as const, label: 'Ver todos tus controles', onSelect: () => setShowingAll(true) }] : []),
  ];

  return (
    <div className="card health-water">
      <div className="health-water-head">
        <span className="item-text with-icon">
          <Icon name="calendar" />
          Tu peso y medidas
        </span>
        <HeaderMenu
          title="Tu peso y medidas"
          subtitle={`Registra tu peso y tus medidas cada 4 semanas para ver cómo cambias.${sorted.length > 1 ? ' En todos tus controles ves cada uno con lo que cambió desde el anterior.' : ''}`}
          options={menuOptions}
        />
      </div>
      {last ? (
        <div className="row-stack">
          <button type="button" className="item-text measure-weight" onClick={() => setCharting(WEIGHT_ROW)}>
            <Measured current={last.weightKg} previous={previous?.weightKg} unit="kg" />
          </button>
          <span className="muted small">Toca tu peso o una medida para ver su gráfico.</span>
          <MeasureTable last={last} previous={previous} onSelect={setCharting} />
          <span className="muted small">Último control: {formatLongDate(last.at).toLowerCase()}</span>
          <span className="muted small">{nextText}</span>
        </div>
      ) : (
        <p className="muted small">Anota tu peso y tus medidas cada 4 semanas para ver cómo cambias. {nextText}</p>
      )}
      {editing && (
        <BodyCheckSheet
          weightKg={last?.weightKg ?? weightKg}
          sex={sex}
          onSave={(check) => {
            onSave(check);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
      {charting && <MeasureChartSheet row={charting} checks={sorted} onClose={() => setCharting(undefined)} />}
      {showingAll && (
        <Sheet title="Tus controles" onClose={() => setShowingAll(false)}>
          <ul className="info-list">
            {sorted
              .map((check, index) => ({ check, before: sorted[index - 1] }))
              .reverse()
              .map(({ check, before }) => (
                <li key={check.at} className="day-exercise">
                  <span className="check-head">
                    <span className="item-text">{formatLongDate(check.at)}</span>
                    <span className="item-text">
                      <Measured current={check.weightKg} previous={before?.weightKg} unit="kg" />
                    </span>
                  </span>
                  <MeasureTable last={check} previous={before} />
                </li>
              ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}

interface BodyCheckSheetProps {
  weightKg: number;
  /** Para los ejemplos de cada medida. */
  sex: Sex;
  onSave: (check: BodyCheck) => void;
  onClose: () => void;
}

export function BodyCheckSheet({ weightKg, sex, onSave, onClose }: BodyCheckSheetProps) {
  const [weight, setWeight] = useState(number(weightKg));
  const [measures, setMeasures] = useState<Record<BodyMeasure, string>>(
    () => Object.fromEntries(BODY_MEASURES.map((measure) => [measure, ''])) as Record<BodyMeasure, string>,
  );
  const [error, setError] = useState<string>();

  const save = () => {
    const weightValue = parseDecimal(weight);
    if (weightValue === undefined || weightValue < MIN_WEIGHT_KG || weightValue > MAX_WEIGHT_KG) {
      setError(`El peso debe estar entre ${MIN_WEIGHT_KG} y ${MAX_WEIGHT_KG} kg.`);
      return;
    }
    const check: BodyCheck = { at: Date.now(), weightKg: weightValue };
    for (const measure of BODY_MEASURES) {
      if (measures[measure].trim() === '') continue;
      const value = parseDecimal(measures[measure]);
      if (value === undefined || value < MIN_MEASURE_CM || value > MAX_MEASURE_CM) {
        setError(`${BODY_MEASURE_LABELS[measure]}: escribe una medida entre ${MIN_MEASURE_CM} y ${MAX_MEASURE_CM} cm, o déjala vacía.`);
        return;
      }
      check[measure] = value;
    }
    onSave(check);
  };

  return (
    <Sheet
      title="Registrar control"
      subtitle="El peso actualiza tu meta de agua y tus calorías. Las medidas son opcionales."
      onClose={onClose}
      action={<ActionButton icon="check" label="Guardar control" width="grow" onClick={save} />}
    >
      <div className="sheet-form-fields">
        <NumberField label="Peso (kg)" value={weight} example={WEIGHT_EXAMPLES_KG[sex]} min={MIN_WEIGHT_KG} max={MAX_WEIGHT_KG} step={WEIGHT_STEP_KG} onChange={setWeight} />
        <div className="grid-2">
          {BODY_MEASURES.map((measure) => (
            <NumberField
              key={measure}
              label={`${BODY_MEASURE_LABELS[measure]} (cm)`}
              value={measures[measure]}
              example={BODY_MEASURE_EXAMPLES[sex][measure]}
              min={MIN_MEASURE_CM}
              max={MAX_MEASURE_CM}
              step={MEASURE_STEP_CM}
              onChange={(value) => setMeasures({ ...measures, [measure]: value })}
            />
          ))}
        </div>
      </div>
      {error && <p className="banner">{error}</p>}
    </Sheet>
  );
}
