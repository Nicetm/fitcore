import type { Severity, Zone } from '../domain/types';
import { OptionCards } from './Choices';
import { SEVERITY_OPTIONS, ZONE_LABELS, ZONES } from './labels';

interface PainPickerProps {
  zone?: Zone;
  severity: Severity;
  /** Zonas que carga el ejercicio: se listan primero. */
  suggested?: Zone[];
  /** La molestia es opcional: se ofrece «Nada», marcada mientras no se elija una zona. */
  allowNone?: boolean;
  onChange: (zone: Zone | undefined, severity: Severity) => void;
}

/** ¿Dónde? y ¿cuánto? de una molestia. */
export function PainPicker({ zone, severity, suggested = [], allowNone = false, onChange }: PainPickerProps) {
  const ordered = [...suggested, ...ZONES.filter((candidate) => !suggested.includes(candidate))];
  const pill = (key: string, label: string, selected: boolean, select: () => void) => (
    <button key={key} type="button" className={selected ? 'pill is-on' : 'pill'} aria-pressed={selected} onClick={select}>
      {label}
    </button>
  );

  return (
    <>
      <p className="eyebrow sheet-label">¿Dónde?</p>
      <div className="pills">
        {allowNone && pill('none', 'Nada', zone === undefined, () => onChange(undefined, severity))}
        {ordered.map((candidate) => pill(candidate, ZONE_LABELS[candidate], zone === candidate, () => onChange(candidate, severity)))}
      </div>
      {zone && (
        <>
          <p className="eyebrow sheet-label">¿Cuánto?</p>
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
