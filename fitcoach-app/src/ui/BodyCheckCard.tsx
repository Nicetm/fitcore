import { Icon } from '@fitcore/brand/Icons';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { formatLongDate, parseDecimal } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';
import { BODY_MEASURE_LABELS, BODY_MEASURES, nextCheckAt, sortChecks, type BodyCheck, type BodyMeasure } from '../domain/bodyChecks';

const MIN_WEIGHT_KG = 30;
const MAX_WEIGHT_KG = 300;
const MIN_MEASURE_CM = 10;
const MAX_MEASURE_CM = 250;

function number(value: number): string {
  return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}

/** «−1,5 kg» o «+2 cm» contra el control anterior; nada si no cambió o no hay con qué comparar. */
function delta(current: number | undefined, previous: number | undefined, unit: string): string {
  if (current === undefined || previous === undefined || current === previous) return '';
  const difference = current - previous;
  return ` (${difference > 0 ? '+' : '−'}${number(Math.abs(difference))} ${unit})`;
}

interface BodyCheckCardProps {
  checks: BodyCheck[];
  now: number;
  /** Peso del perfil, para partir el formulario. */
  weightKg: number;
  onSave: (check: BodyCheck) => void;
}

/** Control cada 4 semanas: el último registrado con su cambio, cuándo toca el próximo y el formulario para anotarlo. */
export function BodyCheckCard({ checks, now, weightKg, onSave }: BodyCheckCardProps) {
  const [editing, setEditing] = useState(false);
  const [showingAll, setShowingAll] = useState(false);
  const sorted = sortChecks(checks);
  const last = sorted.at(-1);
  const previous = sorted.at(-2);
  const due = nextCheckAt(checks, now);
  const isDue = due <= now;

  return (
    <div className="card health-water">
      <div className="health-water-head">
        <span className="item-text with-icon">
          <Icon name="calendar" />
          Control
        </span>
        <span className="muted small">{isDue ? 'Te toca hoy' : `Próximo: ${formatLongDate(due).toLowerCase()}`}</span>
      </div>
      {last ? (
        <div className="row-stack">
          <span className="item-text">
            {number(last.weightKg)} kg{delta(last.weightKg, previous?.weightKg, 'kg')}
          </span>
          <span className="muted small">
            {BODY_MEASURES.filter((measure) => last[measure] !== undefined)
              .map((measure) => `${BODY_MEASURE_LABELS[measure]} ${number(last[measure] ?? 0)} cm${delta(last[measure], previous?.[measure], 'cm')}`)
              .join(' · ') || 'Sin medidas'}
          </span>
          <span className="muted small">Último control: {formatLongDate(last.at).toLowerCase()}</span>
        </div>
      ) : (
        <p className="muted small">Anota tu peso y tus medidas cada 4 semanas para ver cómo cambias.</p>
      )}
      <ActionButton variant={isDue ? 'primary' : 'ghost'} icon="plus" label="Registrar control" onClick={() => setEditing(true)} />
      {sorted.length > 1 && (
        <button type="button" className="link-button" onClick={() => setShowingAll(true)}>
          Ver todos tus controles
        </button>
      )}
      {editing && (
        <BodyCheckSheet
          weightKg={last?.weightKg ?? weightKg}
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
            {[...sorted].reverse().map((check) => (
              <li key={check.at} className="day-exercise">
                <span className="item-text">{number(check.weightKg)} kg</span>
                <span className="muted small">
                  {formatLongDate(check.at)}
                  {BODY_MEASURES.filter((measure) => check[measure] !== undefined)
                    .map((measure) => ` · ${BODY_MEASURE_LABELS[measure]} ${number(check[measure] ?? 0)} cm`)
                    .join('')}
                </span>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}

function BodyCheckSheet({ weightKg, onSave, onClose }: { weightKg: number; onSave: (check: BodyCheck) => void; onClose: () => void }) {
  const [weight, setWeight] = useState(number(weightKg));
  const [measures, setMeasures] = useState<Record<BodyMeasure, string>>({ waistCm: '', hipCm: '', armCm: '', thighCm: '' });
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
    <Sheet title="Registrar control" subtitle="El peso actualiza tu meta de agua y tus calorías. Las medidas son opcionales." onClose={onClose}>
      <div className="sheet-form-fields">
        <label className="field">
          <span className="eyebrow">Peso (kg)</span>
          <input className="text-field" inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
        </label>
        <div className="grid-2">
          {BODY_MEASURES.map((measure) => (
            <label key={measure} className="field">
              <span className="eyebrow">{BODY_MEASURE_LABELS[measure]} (cm)</span>
              <input
                className="text-field"
                inputMode="decimal"
                value={measures[measure]}
                onChange={(event) => setMeasures({ ...measures, [measure]: event.target.value })}
              />
            </label>
          ))}
        </div>
      </div>
      {error && <p className="banner">{error}</p>}
      <div className="sheet-actions">
        <ActionButton icon="check" label="Guardar control" onClick={save} />
      </div>
    </Sheet>
  );
}
