import { Icon, type IconName } from '@fitcore/brand/Icons';
import { EQUIPMENT_LABELS, ZONE_LABELS } from '@fitcore/shared/catalog';
import { formatLongDate } from '@fitcore/shared/membership';
import { describeWeekdays, GOAL_LABELS, PLACE_LABELS } from '@fitcore/shared/plan';
import type { Preferences, WeightUnit } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { UnitToggle } from '@fitcore/training/ui/UnitToggle';
import { useState, type ReactNode } from 'react';
import { ageOn, restingKcal, waterGoalMl } from '../domain/health';
import { glassesLeft, TRAINING_HOUR, WATER_END_HOUR, WATER_START_HOUR, type ReminderSettings } from '../domain/reminders';
import type { Profile } from '../domain/types';
import type { CloudBackup } from '../useCloudBackup';
import { BackupCard } from './BackupCard';

interface ProfileScreenProps {
  profile: Profile;
  today: string;
  preferences: Preferences;
  unit: WeightUnit;
  onEdit: () => void;
  onPreferencesChange: (preferences: Preferences) => void;
  onUnitChange: (unit: WeightUnit) => void;
  reminders: ReminderSettings;
  onRemindersChange: (settings: ReminderSettings) => void;
  backup: CloudBackup;
  onDeleteAll: () => void;
}

/** Lo que el usuario le contó a su coach, para revisarlo y cambiarlo; con eso la app arma el plan. */
export function ProfileScreen(props: ProfileScreenProps) {
  const { profile, today, preferences, unit, onEdit, onPreferencesChange, onUnitChange, reminders, onRemindersChange, backup, onDeleteAll } = props;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const trainsAtHome = profile.practices.some((practice) => practice.place === 'casa');

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <UnitToggle unit={unit} onChange={onUnitChange} />
      </header>

      <Field title="Tus datos">
        <InfoRow icon="user" action={{ label: 'Editar', onClick: onEdit }}>
          <span className="item-text">{profile.name}</span>
          <span className="muted small">
            {profile.sex === 'mujer' ? 'Mujer' : 'Hombre'} · {ageOn(profile.birthDate, today)} años · nació el {formatLongDate(profile.birthDate)}
          </span>
          <span className="muted small">
            {profile.weightKg.toLocaleString('es-CL')} kg · {profile.heightCm} cm
          </span>
          <span className="muted small">
            Gasto en reposo: {restingKcal(profile, today)} kcal al día · agua: {(waterGoalMl(profile) / 1000).toLocaleString('es-CL')} litros al día
          </span>
        </InfoRow>
      </Field>

      <Field title="Tu plan">
        <ul className="row-list">
          <li>
            <InfoRow icon="star">
              <span className="item-text">{GOAL_LABELS[profile.goal]}</span>
              <span className="muted small">Objetivo</span>
            </InfoRow>
          </li>
          {profile.practices.map((practice) => (
            <li key={practice.place}>
              <InfoRow icon={practice.place === 'gimnasio' ? 'dumbbell' : 'home'}>
                <span className="item-text">{PLACE_LABELS[practice.place]}</span>
                <span className="muted small">{describeWeekdays(practice.days)}</span>
              </InfoRow>
            </li>
          ))}
          {trainsAtHome && (
            <li>
              <InfoRow icon="kettlebell">
                <span className="item-text">
                  {profile.homeEquipment.length === 0 ? 'Solo tu peso corporal' : profile.homeEquipment.map((item) => EQUIPMENT_LABELS[item]).join(', ')}
                </span>
                <span className="muted small">Equipo en casa</span>
              </InfoRow>
            </li>
          )}
          <li>
            <InfoRow icon="heart">
              <span className="item-text">{profile.careZones.length === 0 ? 'Ninguna' : profile.careZones.map((zone) => ZONE_LABELS[zone]).join(', ')}</span>
              <span className="muted small">Zonas a cuidar</span>
            </InfoRow>
          </li>
        </ul>
        <button type="button" className="link-button" onClick={onEdit}>
          Cambiar mi plan
        </button>
      </Field>

      <Field title="Antes de entrenar">
        <ToggleRow
          icon="help"
          title="Preguntar «¿Cómo llegas hoy?»"
          on={preferences.askDayCheck}
          onToggle={() => onPreferencesChange({ ...preferences, askDayCheck: !preferences.askDayCheck })}
        />
      </Field>

      <Field title="Recordatorios">
        <ul className="row-list">
          <li>
            <ToggleRow
              icon="calendar"
              title="Entrenamiento"
              detail={`A las ${TRAINING_HOUR}:00 los días que te toca`}
              on={reminders.training}
              onToggle={() => onRemindersChange({ ...reminders, training: !reminders.training })}
            />
          </li>
          <li>
            <ToggleRow
              icon="drop"
              title="Agua"
              detail={`${glassesLeft(waterGoalMl(profile), 0)} avisos al día, uno por vaso, de ${WATER_START_HOUR}:00 a ${WATER_END_HOUR}:00`}
              on={reminders.water}
              onToggle={() => onRemindersChange({ ...reminders, water: !reminders.water })}
            />
          </li>
        </ul>
      </Field>

      {backup.available && (
        <Field title="Respaldo">
          <BackupCard backup={backup} />
        </Field>
      )}

      <ActionButton icon="stop" label="Borrar mis datos" variant="ghost" onClick={() => setConfirmingDelete(true)} />

      {confirmingDelete && (
        <Sheet
          title="Borrar mis datos"
          subtitle={
            backup.user
              ? 'Se borran tu perfil, tus entrenamientos y tu registro de agua de este teléfono, y se cierra tu cuenta de Google. Lo respaldado en tu cuenta se mantiene.'
              : 'Se borran tu perfil, tus entrenamientos y tu registro de agua de este teléfono. No se puede deshacer.'
          }
          onClose={() => setConfirmingDelete(false)}
        >
          <div className="sheet-actions">
            <ActionButton icon="check" label="Borrar todo" onClick={onDeleteAll} />
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="field">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

interface ToggleRowProps {
  icon: IconName;
  title: string;
  detail?: string;
  on: boolean;
  onToggle: () => void;
}

function ToggleRow({ icon, title, detail, on, onToggle }: ToggleRowProps) {
  return (
    <button type="button" className={on ? 'row-card toggle-row is-on' : 'row-card toggle-row'} aria-pressed={on} onClick={onToggle}>
      <span className="thumb" aria-hidden="true">
        <Icon name={icon} size="md" />
      </span>
      <span className="row-main row-stack">
        <span className="item-text">{title}</span>
        {detail && <span className="muted small">{detail}</span>}
      </span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

function InfoRow({ icon, action, children }: { icon: IconName; action?: { label: string; onClick: () => void }; children: ReactNode }) {
  return (
    <div className="row-card">
      <span className="thumb" aria-hidden="true">
        <Icon name={icon} size="md" />
      </span>
      <span className="row-main row-stack">{children}</span>
      {action && (
        <button type="button" className="text-button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
