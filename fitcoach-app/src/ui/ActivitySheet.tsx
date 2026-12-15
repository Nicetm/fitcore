import { Icon } from '@fitcore/brand/Icons';
import { useState } from 'react';
import { activityKcal, DISCIPLINE_LABELS, DISCIPLINES, INTENSITIES, INTENSITY_LABELS } from '../domain/disciplines';
import type { Activity, Discipline, Intensity } from '../domain/types';
import { Sheet } from './Sheet';

const MINUTES_STEP = 5;
const MIN_MINUTES = 5;
const DEFAULT_MINUTES = 45;

interface ActivitySheetProps {
  /** Deporte propuesto: el que le toca hoy, si hay. */
  suggested?: Discipline;
  day: string;
  weightKg: number;
  onSave: (activity: Activity) => void;
  onClose: () => void;
}

/** Registrar una actividad hecha (en una clase o por su cuenta): cuenta en la semana y en las calorías. */
export function ActivitySheet({ suggested, day, weightKg, onSave, onClose }: ActivitySheetProps) {
  const [discipline, setDiscipline] = useState<Discipline>(suggested ?? 'gimnasio');
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [intensity, setIntensity] = useState<Intensity>('moderada');
  const [distance, setDistance] = useState('');
  const kcal = activityKcal(discipline, intensity, minutes, weightKg);
  const distanceKm = Number(distance.replace(',', '.'));

  const save = () =>
    onSave({
      id: crypto.randomUUID(),
      discipline,
      day,
      minutes,
      intensity,
      distanceKm: discipline === 'ciclismo' && distanceKm > 0 ? distanceKm : undefined,
      kcal,
      createdAt: Date.now(),
    });

  return (
    <Sheet title="Registrar actividad" onClose={onClose}>
      <div className="field">
        <span>Deporte</span>
        <div className="chips">
          {DISCIPLINES.map((value) => (
            <button key={value} type="button" className={discipline === value ? 'chip is-on' : 'chip'} onClick={() => setDiscipline(value)}>
              {DISCIPLINE_LABELS[value]}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Duración</span>
        <div className="stepper">
          <button type="button" aria-label="Menos minutos" disabled={minutes <= MIN_MINUTES} onClick={() => setMinutes(minutes - MINUTES_STEP)}>
            −
          </button>
          <strong>{minutes} min</strong>
          <button type="button" aria-label="Más minutos" onClick={() => setMinutes(minutes + MINUTES_STEP)}>
            +
          </button>
        </div>
      </div>
      <div className="field">
        <span>Intensidad</span>
        <div className="chips">
          {INTENSITIES.map((value) => (
            <button key={value} type="button" className={intensity === value ? 'chip is-on' : 'chip'} onClick={() => setIntensity(value)}>
              {INTENSITY_LABELS[value]}
            </button>
          ))}
        </div>
      </div>
      {discipline === 'ciclismo' && (
        <label className="field">
          <span>Distancia en km (si fue al aire libre)</span>
          <input inputMode="decimal" value={distance} onChange={(event) => setDistance(event.target.value)} />
        </label>
      )}
      <p className="notice">
        Gastaste unas <strong>{kcal} kcal</strong>. Es una estimación según el deporte, la intensidad, la duración y tu peso.
      </p>
      <button type="button" className="button block" onClick={save}>
        <Icon name="check" />
        Guardar
      </button>
    </Sheet>
  );
}
