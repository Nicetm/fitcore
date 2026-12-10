import type { Severity, Zone } from '../domain/types';
import { OptionCards } from './Choices';
import { SEVERITY_OPTIONS, ZONE_LABELS, ZONES } from './labels';

interface PainPickerProps {
  zone?: Zone;
  severity: Severity;
  /** Zonas que carga el ejercicio: se listan primero. */
  suggested?: Zone[];
  onChange: (zone: Zone | undefined, severity: Severity) => void;
}

/** ¿Dónde? y ¿cuánto? de una molestia. */
export function PainPicker({ zone, severity, suggested = [], onChange }: PainPickerProps) {
  const ordered = [...suggested, ...ZONES.filter((candidate) => !suggested.includes(candidate))];

  return (
    <>
      <p className="section-title sheet-label">¿Dónde?</p>
      <div className="pills">
        {ordered.map((candidate) => (
          <button
            key={candidate}
            type="button"
            className={zone === candidate ? 'pill is-on' : 'pill'}
            aria-pressed={zone === candidate}
            onClick={() => onChange(zone === candidate ? undefined : candidate, severity)}
          >
            {ZONE_LABELS[candidate]}
          </button>
        ))}
      </div>
      {zone && (
        <>
          <p className="section-title sheet-label">¿Cuánto?</p>
          <OptionCards columns={2} options={SEVERITY_OPTIONS} value={severity} onChange={(value) => onChange(zone, value)} />
          <p className="muted small spaced">
            {severity === 'mild'
              ? 'Mantenemos los ejercicios con menos carga. Detente si el dolor aumenta.'
              : 'Cambiamos los ejercicios que cargan esa zona por alternativas.'}
          </p>
        </>
      )}
    </>
  );
}
