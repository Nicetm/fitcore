import { Icon } from '@fitcore/brand/Icons';
import type { Preferences, WeightUnit } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { UnitToggle } from '@fitcore/training/ui/UnitToggle';
import { useBack } from '@fitcore/training/ui/useBack';
import { useState } from 'react';
import { cloudErrorMessage } from '../cloud';
import { waterGoalMl } from '../domain/health';
import { glassesLeft, TRAINING_HOUR, WATER_END_HOUR, WATER_START_HOUR, type ReminderSettings } from '../domain/reminders';
import type { Profile } from '../domain/types';
import type { VoiceName } from '../domain/voice';
import type { BackupStatus, CloudAccount } from '../useCloudAccount';
import { Field, InfoRow, ToggleRow } from './SettingsRows';
import { VoiceNameField } from './VoiceNameField';
import { LegalSheet } from './LegalSheet';
import { PRIVACY, TERMS } from '../domain/legal';

interface SettingsScreenProps {
  profile: Profile;
  preferences: Preferences;
  unit: WeightUnit;
  onPreferencesChange: (preferences: Preferences) => void;
  onUnitChange: (unit: WeightUnit) => void;
  reminders: ReminderSettings;
  onRemindersChange: (settings: ReminderSettings) => void;
  /** Nombre con que se llama al coach en el control por voz. */
  voiceName: VoiceName;
  onVoiceNameChange: (name: VoiceName) => void;
  account: CloudAccount;
  /** Sale de la cuenta y deja el teléfono sin datos; lo respaldado se mantiene. */
  onSignOut: () => Promise<void>;
  /** Con cuenta: la elimina con todo lo respaldado. Sin cuenta (navegador): borra los datos del teléfono. */
  onDelete: () => Promise<void>;
  onBack: () => void;
}

const BACKUP_TEXT: Record<BackupStatus, string> = {
  syncing: 'Respaldando…',
  saved: 'Respaldado. Si cambias de teléfono, entra con esta misma cuenta.',
  error: 'No se pudo respaldar. Revisa tu conexión; se reintenta con el próximo cambio.',
};

/** Cómo funciona la app (unidad, avisos, voz y cuenta), aparte de los datos y el plan de Perfil. */
export function SettingsScreen(props: SettingsScreenProps) {
  const { profile, preferences, unit, onPreferencesChange, onUnitChange, reminders, onRemindersChange, voiceName, onVoiceNameChange } = props;
  const { account, onSignOut, onDelete, onBack } = props;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState<'terms' | 'privacy'>();
  useBack(onBack);

  const act = async (action: () => Promise<void>) => {
    setWorking(true);
    setError(undefined);
    try {
      await action();
    } catch (caught) {
      setError(cloudErrorMessage(caught));
      setWorking(false);
    }
  };

  return (
    <div className="screen profile">
      <header className="settings-header">
        <button type="button" className="icon-button" aria-label="Volver a Perfil" onClick={onBack}>
          <Icon name="back" size="md" />
        </button>
        <h1 className="title">Ajustes</h1>
      </header>

      <Field title="Unidad de peso">
        <UnitToggle unit={unit} onChange={onUnitChange} />
      </Field>

      <Field title="Antes de entrenar">
        <ToggleRow
          icon="help"
          title="Preguntar ¿Cómo llegas hoy?"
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
              detail={`A las ${TRAINING_HOUR}:00 los días que te toca, y el control cada 4 semanas`}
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

      <Field title="Control por voz">
        <VoiceNameField name={voiceName} onChange={onVoiceNameChange} />
      </Field>

      <Field title="Legal">
        <ActionButton icon="arrow-right" label="Términos y condiciones" variant="ghost" onClick={() => setReading('terms')} />
        <ActionButton icon="arrow-right" label="Política de privacidad" variant="ghost" onClick={() => setReading('privacy')} />
      </Field>

      {account.user && (
        <Field title="Cuenta">
          <InfoRow icon="user">
            <span className="item-text">{account.user.email ?? account.user.name ?? 'Tu cuenta'}</span>
            <span className="muted small">{BACKUP_TEXT[account.status]}</span>
          </InfoRow>
          <ActionButton icon="logout" label="Cerrar sesión" variant="ghost" onClick={() => void act(onSignOut)} />
        </Field>
      )}

      <ActionButton
        icon="stop"
        label={account.user ? 'Eliminar mi cuenta' : 'Borrar mis datos'}
        variant="ghost"
        onClick={() => setConfirmingDelete(true)}
      />
      {error && !confirmingDelete && <p className="banner">{error}</p>}

      {reading === 'terms' && <LegalSheet title="Términos y condiciones" sections={TERMS} onClose={() => setReading(undefined)} />}
      {reading === 'privacy' && <LegalSheet title="Política de privacidad" sections={PRIVACY} onClose={() => setReading(undefined)} />}

      {confirmingDelete && (
        <Sheet
          title={account.user ? 'Eliminar mi cuenta' : 'Borrar mis datos'}
          subtitle={
            account.user
              ? 'Se borran tu cuenta, todo lo respaldado y los datos de este teléfono: perfil, entrenamientos y agua. No se puede deshacer.'
              : 'Se borran tu perfil, tus entrenamientos y tu registro de agua de este teléfono. No se puede deshacer.'
          }
          onClose={() => setConfirmingDelete(false)}
        >
          {error && <p className="banner">{error}</p>}
          <div className="sheet-actions">
            <ActionButton icon="check" label={working ? 'Eliminando…' : 'Eliminar todo'} disabled={working} onClick={() => void act(onDelete)} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
