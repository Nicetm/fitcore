import { formatLongDate } from '@fitcore/shared/membership';
import type { ReactNode } from 'react';
import { useAccount } from '../account/AccountGate';
import type { Preferences, WeightUnit, Zone } from '../domain/types';
import { ZONE_LABELS } from './labels';
import { UnitToggle } from './UnitToggle';

interface ProfileScreenProps {
  /** Zonas a cuidar registradas por el trainer en la última evaluación. */
  careZones: Zone[];
  preferences: Preferences;
  unit: WeightUnit;
  onChange: (preferences: Preferences) => void;
  onUnitChange: (unit: WeightUnit) => void;
}

/** Cuenta y preferencias del cliente. El plan, el equipo y las lesiones los define el trainer. */
export function ProfileScreen({ careZones, preferences, unit, onChange, onUnitChange }: ProfileScreenProps) {
  const { account, signOut } = useAccount();

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <UnitToggle unit={unit} onChange={onUnitChange} />
      </header>

      <Field title="Cuenta">
        <div className="place-card">
          <div className="place-text">
            <strong>{account.name}</strong>
            {account.lastDay && <span className="muted small">Plan vigente hasta el {formatLongDate(account.lastDay)}</span>}
          </div>
          <button type="button" className="text-button" onClick={signOut}>
            Cerrar sesión
          </button>
        </div>
      </Field>

      <Field
        title="Zonas a cuidar"
        hint="Las registró tu trainer en la evaluación: la app nunca te propone ejercicios que las exijan. Si cambian, coméntalo con tu trainer."
      >
        <div className="place-card">
          <span className="item-text">{careZones.length === 0 ? 'Ninguna' : careZones.map((zone) => ZONE_LABELS[zone]).join(', ')}</span>
        </div>
      </Field>

      <Field title="Antes de entrenar">
        <button
          type="button"
          className={preferences.askDayCheck ? 'toggle-row is-on' : 'toggle-row'}
          aria-pressed={preferences.askDayCheck}
          onClick={() => onChange({ ...preferences, askDayCheck: !preferences.askDayCheck })}
        >
          <span>Preguntar «¿Cómo llegas hoy?»</span>
          <span className="switch" aria-hidden="true" />
        </button>
      </Field>
    </div>
  );
}

function Field({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="field">
      <p className="eyebrow">{title}</p>
      {children}
      {hint && <p className="muted small">{hint}</p>}
    </section>
  );
}
