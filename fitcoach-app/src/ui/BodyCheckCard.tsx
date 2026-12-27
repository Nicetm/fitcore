import { Icon } from '@fitcore/brand/Icons';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { formatLongDate, parseDecimal } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { TrendMark } from '@fitcore/training/ui/TrendMark';
import { useState } from 'react';
import { HeaderMenu, type MenuOption } from './HeaderMenu';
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

/** Filas de la tabla de medidas: las de cada lado del cuerpo van juntas (izquierda · derecha). */
const MEASURE_ROWS: { label: string; measures: BodyMeasure[] }[] = [
  { label: 'Cuello', measures: ['neckCm'] },
  { label: 'Hombros', measures: ['shouldersCm'] },
  { label: 'Pecho', measures: ['chestCm'] },
  { label: 'Espalda', measures: ['backCm'] },
  { label: 'Cintura', measures: ['waistCm'] },
  { label: 'Cadera', measures: ['hipCm'] },
  { label: 'Bíceps', measures: ['armLeftCm', 'armRightCm'] },
  { label: 'Antebrazo', measures: ['forearmLeftCm', 'forearmRightCm'] },
  { label: 'Muslo', measures: ['thighLeftCm', 'thighRightCm'] },
  { label: 'Gemelo', measures: ['calfLeftCm', 'calfRightCm'] },
];
/** En las filas con dos medidas, de qué lado es cada una. */
const SIDES = ['izq.', 'der.'];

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

/** Tabla con las medidas anotadas en el último control, cada una con su cambio. */
function MeasureTable({ last, previous }: { last: BodyCheck; previous: BodyCheck | undefined }) {
  const rows = MEASURE_ROWS.filter(({ measures }) => measures.some((measure) => last[measure] !== undefined));
  if (rows.length === 0) return <span className="muted small">Aún no has ingresado tus medidas.</span>;
  return (
    <dl className="measure-table">
      {rows.map(({ label, measures }) => (
        <div key={label} className="measure-row">
          <dt className="muted small">{label}</dt>
          <dd className="small measure-sides">
            {measures.map((measure, index) => {
              const value = last[measure];
              return (
                <span key={measure} className="measure-value">
                  {measures.length > 1 && <span className="muted">{SIDES[index]}</span>}
                  {value === undefined ? '—' : <Measured current={value} previous={previous?.[measure]} unit="cm" />}
                </span>
              );
            })}
          </dd>
        </div>
      ))}
    </dl>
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
  const sorted = sortChecks(checks);
  const last = sorted.at(-1);
  const previous = sorted.at(-2);
  const due = nextCheckAt(checks, now);
  const isDue = due <= now;
  const nextText = isDue ? 'Te toca registrar tu control hoy.' : `Próximo control: ${formatLongDate(due).toLowerCase()}`;
  const menuOptions: MenuOption[] = [
    { label: 'Registrar control', onSelect: () => setEditing(true) },
    ...(sorted.length > 1 ? [{ label: 'Ver todos tus controles', onSelect: () => setShowingAll(true) }] : []),
  ];

  return (
    <div className="card health-water">
      <div className="health-water-head">
        <span className="item-text with-icon">
          <Icon name="calendar" />
          Tu peso y medidas
        </span>
        <HeaderMenu title="Tu peso y medidas" options={menuOptions} />
      </div>
      {last ? (
        <div className="row-stack">
          <span className="item-text">
            <Measured current={last.weightKg} previous={previous?.weightKg} unit="kg" />
          </span>
          <MeasureTable last={last} previous={previous} />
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
