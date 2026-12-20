import { describeSlots } from '@fitcore/shared/companionship';
import { formatLongDate, todayInChile } from '@fitcore/shared/membership';
import { formatPhone, normalizePhone } from '@fitcore/shared/phone';
import { formatRut } from '@fitcore/shared/rut';
import { useEffect, useState, type ReactNode } from 'react';
import { AccountError } from '../account/account';
import { useAccount } from '../account/AccountGate';
import { loadPendingZoneNotices, notifyZoneRelief } from '../account/careZones';
import { loadMyCompanionship, loadMyData, loadMyMembership, type MyCompanionship, type MyData, type MyMembership } from '../account/myData';
import { loadMyTrainer, type MyTrainer } from '../account/trainer';
import type { Equipment, Preferences, WeightUnit, Zone } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { ChangePasswordSheet } from './ChangePasswordSheet';
import { ContactTrainerSheet } from './ContactTrainerSheet';
import { HomeEquipmentSheet } from './HomeEquipmentSheet';
import { Icon } from '@fitcore/brand/Icons';
import { MyDataSheet } from './MyDataSheet';
import { EQUIPMENT_LABELS, ZONE_LABELS } from '@fitcore/training/ui/labels';
import { UnitToggle } from '@fitcore/training/ui/UnitToggle';

interface ProfileScreenProps {
  /** Zonas a cuidar registradas por el trainer en la última evaluación. */
  careZones: Zone[];
  /** Equipo que el alumno marcó que tiene en casa. */
  homeEquipment: Equipment[];
  /** Vuelve a leer el plan después de guardar el equipo. */
  onHomeEquipmentSaved: () => void;
  preferences: Preferences;
  unit: WeightUnit;
  onChange: (preferences: Preferences) => void;
  onUnitChange: (unit: WeightUnit) => void;
}

/** Cuenta y preferencias del cliente, y el equipo que tiene en casa. El plan y las lesiones los define el trainer. */
export function ProfileScreen({ careZones, homeEquipment, onHomeEquipmentSaved, preferences, unit, onChange, onUnitChange }: ProfileScreenProps) {
  const { account, signOut, rename, openRenewal } = useAccount();
  const [pending, setPending] = useState<Zone[]>([]);
  const [sending, setSending] = useState<Zone>();
  const [noticeError, setNoticeError] = useState<string>();
  /** `null` mientras carga; `undefined` si no tiene trainer asignado. */
  const [trainer, setTrainer] = useState<MyTrainer | undefined | null>(null);
  const [trainerError, setTrainerError] = useState<string>();
  const [writing, setWriting] = useState(false);
  const [myData, setMyData] = useState<MyData>();
  const [membership, setMembership] = useState<MyMembership>();
  const [companionship, setCompanionship] = useState<MyCompanionship>();
  const [myDataError, setMyDataError] = useState<string>();
  const [editing, setEditing] = useState<'datos' | 'clave' | 'equipo'>();
  const [passwordChanged, setPasswordChanged] = useState(false);

  useEffect(() => {
    loadMyData(account.id).then(setMyData, (error: unknown) => setMyDataError(errorText(error)));
    loadMyMembership(account.id).then(setMembership, (error: unknown) => setMyDataError(errorText(error)));
    loadPendingZoneNotices(account.id).then(setPending, (error: unknown) => setNoticeError(errorText(error)));
    loadMyTrainer().then(setTrainer, (error: unknown) => setTrainerError(errorText(error)));
    loadMyCompanionship(account.id).then(setCompanionship, (error: unknown) => setTrainerError(errorText(error)));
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
        <ul className="row-list">
          <li className="row-card">
            <span className="thumb" aria-hidden="true">
              <Icon name="user" size="md" />
            </span>
            <span className="row-main row-stack">
              <span className="item-text">{account.name}</span>
              {myData && (
                <>
                  <span className="muted small">{formatRut(myData.rut)}</span>
                  <span className="muted small">{myData.birthDate ? formatLongDate(myData.birthDate) : 'Sin fecha de nacimiento'}</span>
                  <span className="muted small">{myData.email ?? 'Sin correo'}</span>
                  <span className="muted small">{myData.phone ? formatPhone(normalizePhone(myData.phone) ?? myData.phone) : 'Sin teléfono'}</span>
                </>
              )}
              {membership && (
                <span className="row-section">
                  <span className="item-text">Plan {membership.planName}</span>
                  <span className="muted small">Vigente hasta el {formatLongDate(membership.lastDay)}</span>
                  <button type="button" className="text-button" onClick={openRenewal}>
                    Renovar plan
                  </button>
                </span>
              )}
            </span>
            {myData && (
              <button type="button" className="text-button" onClick={() => setEditing('datos')}>
                Editar
              </button>
            )}
          </li>
          <li className="row-card">
            <span className="thumb" aria-hidden="true">
              <Icon name="lock" size="md" />
            </span>
            <span className="row-main row-stack">
              <span className="item-text">Clave</span>
              {passwordChanged && <span className="muted small">Clave actualizada</span>}
            </span>
            <button type="button" className="text-button" onClick={() => setEditing('clave')}>
              Cambiar
            </button>
          </li>
        </ul>
        {myDataError && <p className="account-error">{myDataError}</p>}
      </Field>

      {trainer !== null && (
        <Field title="Tu coach">
          <div className="row-card">
            <span className="thumb" aria-hidden="true">
              <Icon name="message" size="md" />
            </span>
            <span className="row-main row-stack">
              <span className="item-text">{trainer?.name ?? 'Sin coach asignado'}</span>
              {trainer && !trainer.phone && <span className="muted small">Aún no tiene WhatsApp registrado en el gimnasio</span>}
              {companionship && (
                <span className="row-section">
                  <span className="item-text">Acompañamiento en el gimnasio</span>
                  {companionship.slots.length > 0 && <span className="muted small">{describeSlots(companionship.slots)}</span>}
                  <span className="muted small">
                    {companionship.start > todayInChile()
                      ? `Desde el ${formatLongDate(companionship.start)} hasta el ${formatLongDate(companionship.lastDay)}`
                      : `Hasta el ${formatLongDate(companionship.lastDay)}`}
                  </span>
                </span>
              )}
            </span>
            {trainer?.phone && (
              <button type="button" className="text-button" onClick={() => setWriting(true)}>
                Escribir
              </button>
            )}
          </div>
        </Field>
      )}
      {trainerError && <p className="account-error">{trainerError}</p>}

      <Field title="Zonas a cuidar">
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
                  {pending.includes(zone) && <span className="muted small">Aviso enviado a tu coach</span>}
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

      <Field title="Equipo en casa">
        <div className="row-card">
          <span className="thumb" aria-hidden="true">
            <Icon name="dumbbell" size="md" />
          </span>
          <span className="row-main row-stack">
            <span className="item-text">
              {homeEquipment.length === 0 ? 'Sin equipo' : homeEquipment.map((item) => EQUIPMENT_LABELS[item]).join(', ')}
            </span>
            <span className="muted small">Tu coach arma tu plan de casa con esto.</span>
          </span>
          <button type="button" className="text-button" onClick={() => setEditing('equipo')}>
            Editar
          </button>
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
            <Icon name="help" size="md" />
          </span>
          <span className="item-text row-main">Preguntar «¿Cómo llegas hoy?»</span>
          <span className="switch" aria-hidden="true" />
        </button>
      </Field>

      <ActionButton icon="logout" label="Cerrar sesión" variant="ghost" onClick={signOut} />

      {writing && trainer?.phone && <ContactTrainerSheet trainer={{ ...trainer, phone: trainer.phone }} onClose={() => setWriting(false)} />}
      {editing === 'datos' && myData && (
        <MyDataSheet
          clientId={account.id}
          data={myData}
          onSaved={(saved) => {
            setMyData(saved);
            rename(saved.name);
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
      {editing === 'equipo' && (
        <HomeEquipmentSheet
          initial={homeEquipment}
          onSaved={() => {
            onHomeEquipmentSaved();
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
      {editing === 'clave' && (
        <ChangePasswordSheet
          onDone={() => {
            setPasswordChanged(true);
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}

function errorText(error: unknown): string {
  return error instanceof AccountError ? error.message : 'Ocurrió un error. Intenta de nuevo.';
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="field">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}
