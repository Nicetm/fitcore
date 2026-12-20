import { Icon } from '@fitcore/brand/Icons';
import { useState } from 'react';
import { activityKcal, INTENSITIES, INTENSITY_LABELS, PLACE_LABELS, PLACES } from '../domain/places';
import type { Activity, Intensity, Place } from '../domain/types';
import { Sheet } from './Sheet';

const MINUTES_STEP = 5;
const MIN_MINUTES = 5;
const DEFAULT_MINUTES = 45;

interface ActivitySheetProps {
  /** Lugar propuesto: el que le toca hoy, si hay. */
  suggested?: Place;
  day: string;
  weightKg: number;
  onSave: (activity: Activity) => void;
  onClose: () => void;
}

/** Registrar un entrenamiento hecho: cuenta en la semana y en las calorías. */
export function ActivitySheet({ suggested, day, weightKg, onSave, onClose }: ActivitySheetProps) {
  const [place, setPlace] = useState<Place>(suggested ?? 'gimnasio');
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [intensity, setIntensity] = useState<Intensity>('moderada');
  const kcal = activityKcal(place, intensity, minutes, weightKg);

  const save = () =>
    onSave({
      id: crypto.randomUUID(),
      place,
      day,
      minutes,
      intensity,
      kcal,
      createdAt: Date.now(),
    });

  return (
    <Sheet title="Registrar actividad" onClose={onClose}>
      <div className="field">
        <span>Lugar</span>
        <div className="chips">
          {PLACES.map((value) => (
            <button key={value} type="button" className={place === value ? 'chip is-on' : 'chip'} onClick={() => setPlace(value)}>
              {PLACE_LABELS[value]}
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
      <p className="notice">
        Gastaste unas <strong>{kcal} kcal</strong>. Es una estimación según el lugar, la intensidad, la duración y tu peso.
      </p>
      <button type="button" className="button block" onClick={save}>
        <Icon name="check" />
        Guardar
      </button>
    </Sheet>
  );
}
