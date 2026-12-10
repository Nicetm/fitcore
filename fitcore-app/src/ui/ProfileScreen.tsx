import { formatLongDate } from '@fitcore/shared/membership';
import type { ReactNode } from 'react';
import { useAccount } from '../account/AccountGate';
import type { Preferences, WeightUnit, Zone } from '../domain/types';
import { Icon } from './Icons';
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
        <div className="row-card">
          <span className="thumb" aria-hidden="true">
            <Icon name="user" size={22} />
          </span>
          <span className="row-main row-stack">
            <span className="item-text">{account.name}</span>
            {account.lastDay && <span className="muted small">Plan vigente hasta el {formatLongDate(account.lastDay)}</span>}
          </span>
          <button type="button" className="text-button" onClick={signOut}>
            Cerrar sesión
          </button>
        </div>
      </Field>

      <Field
        title="Zonas a cuidar"
        hint="Las registró tu trainer en la evaluación: la app nunca te propone ejercicios que las exijan. Si cambian, coméntalo con tu trainer."
      >
        <div className="row-card">
          <span className="thumb" aria-hidden="true">
            <Icon name="heart" size={22} />
          </span>
          <span className="item-text row-main">{careZones.length === 0 ? 'Ninguna' : careZones.map((zone) => ZONE_LABELS[zone]).join(', ')}</span>
        </div>
      </Field>

      <Field title="Antes de entrenar">
        <button
          type="button"
          className={preferences.askDayCheck ? 'row-card toggle-row is-on' : 'row-card toggle-row'}
          aria-pressed={preferences.askDayCheck}
          onClick={() => onChange({ ...preferences, askDayCheck: !preferences.askDayCheck })}
        >
          <span className="thumb" aria-hidden="true">
            <Icon name="help" size={22} />
          </span>
          <span className="item-text row-main">Preguntar «¿Cómo llegas hoy?»</span>
          <span className="switch" aria-hidden="true" />
        </button>
      </Field>
    </div>
  );
}

function Field({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="field">
      <h2 className="section-title">{title}</h2>
      {children}
      {hint && (
        <p className="muted small with-icon hint">
          <Icon name="info" size={16} />
          <span>{hint}</span>
        </p>
      )}
    </section>
  );
}
