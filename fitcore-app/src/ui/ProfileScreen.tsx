import { formatLongDate } from '@fitcore/shared/membership';
import { useEffect, useState, type ReactNode } from 'react';
import { AccountError } from '../account/account';
import { useAccount } from '../account/AccountGate';
import { loadPendingZoneNotices, notifyZoneRelief } from '../account/careZones';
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
  const [pending, setPending] = useState<Zone[]>([]);
  const [sending, setSending] = useState<Zone>();
  const [noticeError, setNoticeError] = useState<string>();

  useEffect(() => {
    loadPendingZoneNotices(account.id).then(setPending, (error: unknown) => setNoticeError(errorText(error)));
  }, [account.id]);

  const notify = async (zone: Zone) => {
    setSending(zone);
    setNoticeError(undefined);
    try {
      await notifyZoneRelief(zone);
      setPending((current) => [...current, zone]);
    } catch (error) {
      setNoticeError(errorText(error));
    } finally {
      setSending(undefined);
    }
  };

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <UnitToggle unit={unit} onChange={onUnitChange} />
      </header>

      <Field title="Cuenta">
        <div className="row-card">
          <span className="thumb" aria-hidden="true">
            <Icon name="user" size="md" />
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
        hint={
          careZones.length === 0
            ? 'Tu trainer las registra en la evaluación si tienes una lesión o molestia.'
            : 'Las registró tu trainer en la evaluación: la app no te propone ejercicios que las exijan. Si una ya no te molesta, avísale y él la quita.'
        }
      >
        {careZones.length === 0 ? (
          <div className="row-card">
            <span className="thumb" aria-hidden="true">
              <Icon name="heart" size="md" />
            </span>
            <span className="item-text row-main">Ninguna</span>
          </div>
        ) : (
          <ul className="row-list">
            {careZones.map((zone) => (
              <li key={zone} className="row-card">
                <span className="thumb" aria-hidden="true">
                  <Icon name="heart" size="md" />
                </span>
                <span className="row-main row-stack">
                  <span className="item-text">{ZONE_LABELS[zone]}</span>
                  {pending.includes(zone) && <span className="muted small">Aviso enviado a tu trainer</span>}
                </span>
                {!pending.includes(zone) && (
                  <button type="button" className="text-button" disabled={sending === zone} onClick={() => void notify(zone)}>
                    Ya no me molesta
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {noticeError && <p className="account-error">{noticeError}</p>}
      </Field>

      <Field title="Antes de entrenar">
        <button
          type="button"
          className={preferences.askDayCheck ? 'row-card toggle-row is-on' : 'row-card toggle-row'}
          aria-pressed={preferences.askDayCheck}
          onClick={() => onChange({ ...preferences, askDayCheck: !preferences.askDayCheck })}
        >
          <span className="thumb" aria-hidden="true">
            <Icon name="help" size="md" />
          </span>
          <span className="item-text row-main">Preguntar «¿Cómo llegas hoy?»</span>
          <span className="switch" aria-hidden="true" />
        </button>
      </Field>
    </div>
  );
}

function errorText(error: unknown): string {
  return error instanceof AccountError ? error.message : 'Ocurrió un error. Intenta de nuevo.';
}

function Field({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="field">
      <h2 className="section-title">{title}</h2>
      {children}
      {hint && (
        <p className="muted small with-icon hint">
          <Icon name="info" />
          <span>{hint}</span>
        </p>
      )}
    </section>
  );
}
