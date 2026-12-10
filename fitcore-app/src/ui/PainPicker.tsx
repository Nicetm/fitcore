import type { PainReport, Severity, Zone } from '../domain/types';
import { SEVERITY_OPTIONS, ZONE_LABELS, ZONES } from './labels';

interface PainPickerProps {
  pains: PainReport[];
  /** Zonas que carga el ejercicio: se listan primero. */
  suggested?: Zone[];
  /** La molestia es opcional: se ofrece «Nada», marcada mientras no se elija ninguna zona. */
  allowNone?: boolean;
  onChange: (pains: PainReport[]) => void;
}

/** ¿Dónde? (una o varias zonas) y ¿cuánto? para cada una. */
export function PainPicker({ pains, suggested = [], allowNone = false, onChange }: PainPickerProps) {
  const ordered = [...suggested, ...ZONES.filter((candidate) => !suggested.includes(candidate))];
  const selected = (zone: Zone) => pains.some((pain) => pain.zone === zone);
  const toggle = (zone: Zone) =>
    onChange(selected(zone) ? pains.filter((pain) => pain.zone !== zone) : [...pains, { zone, severity: 'mild' }]);
  const setSeverity = (zone: Zone, severity: Severity) => onChange(pains.map((pain) => (pain.zone === zone ? { zone, severity } : pain)));

  return (
    <>
      <p className="eyebrow sheet-label">¿Dónde? Puedes marcar varias</p>
      <div className="pills">
        {allowNone && (
          <button type="button" className={pains.length === 0 ? 'pill is-on' : 'pill'} aria-pressed={pains.length === 0} onClick={() => onChange([])}>
            Nada
          </button>
        )}
        {ordered.map((zone) => (
          <button key={zone} type="button" className={selected(zone) ? 'pill is-on' : 'pill'} aria-pressed={selected(zone)} onClick={() => toggle(zone)}>
            {ZONE_LABELS[zone]}
          </button>
        ))}
      </div>
      {pains.length > 0 && (
        <>
          <p className="eyebrow sheet-label">¿Cuánto?</p>
          <ul className="pain-levels">
            {pains.map(({ zone, severity }) => (
              <li key={zone} className="pain-level">
                <span className="item-text">{ZONE_LABELS[zone]}</span>
                <div className="pills">
                  {SEVERITY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={severity === option.value ? 'pill is-on' : 'pill'}
                      aria-pressed={severity === option.value}
                      onClick={() => setSeverity(zone, option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="muted small">{SEVERITY_OPTIONS.find((option) => option.value === severity)?.effect}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
