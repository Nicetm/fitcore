import { useState } from 'react';
import type { DayCheck, Energy, Severity, Zone } from '../domain/types';
import { ENERGY_OPTIONS } from './labels';
import { PainPicker } from './PainPicker';
import { Sheet } from './Sheet';

interface DayCheckSheetProps {
  onCancel: () => void;
  onStart: (dayCheck: DayCheck | undefined, stopAsking: boolean) => void;
}

/** Pregunta opcional antes de empezar; solo afecta la sesión de hoy. */
export function DayCheckSheet({ onCancel, onStart }: DayCheckSheetProps) {
  const [energy, setEnergy] = useState<Energy>('normal');
  const [zone, setZone] = useState<Zone>();
  const [severity, setSeverity] = useState<Severity>('mild');
  const [stopAsking, setStopAsking] = useState(false);

  return (
    <Sheet title="¿Cómo llegas hoy?" subtitle="Solo ajusta la sesión de hoy." onClose={onCancel}>
      <p className="section-title sheet-label">¿Cómo está tu energía?</p>
      <div className="pills">
        {ENERGY_OPTIONS.map(({ value, label }) => (
          <button key={value} type="button" className={energy === value ? 'pill is-on' : 'pill'} aria-pressed={energy === value} onClick={() => setEnergy(value)}>
            {label}
          </button>
        ))}
      </div>
      {energy === 'low' && <p className="muted small spaced">Haremos una serie menos por ejercicio y un poco menos de carga.</p>}

      <p className="section-title sheet-label">¿Algo te molesta hoy?</p>
      <PainPicker
        zone={zone}
        severity={severity}
        allowNone
        onChange={(nextZone, nextSeverity) => {
          setZone(nextZone);
          setSeverity(nextSeverity);
        }}
      />

      <button
        type="button"
        className={stopAsking ? 'row-card toggle-row is-on' : 'row-card toggle-row'}
        aria-pressed={stopAsking}
        onClick={() => setStopAsking(!stopAsking)}
      >
        <span className="item-text row-main">No volver a preguntar</span>
        <span className="switch" aria-hidden="true" />
      </button>

      <div className="sheet-actions">
        <button type="button" className="button button-primary button-block" onClick={() => onStart({ energy, pains: zone ? [{ zone, severity }] : [] }, stopAsking)}>
          Empezar
        </button>
      </div>
    </Sheet>
  );
}
