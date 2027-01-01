import { Icon } from '@fitcore/brand/Icons';
import type { Preferences, WeightUnit } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { UnitToggle } from '@fitcore/training/ui/UnitToggle';
import { useBack } from '@fitcore/training/ui/useBack';
import { useEffect, useState } from 'react';
import { cloudErrorMessage, isSignInCanceled } from '../cloud';
import { notificationsState, type NotificationsState } from '../notifications';
import { waterGoalMl } from '../domain/health';
import { PRIVACY, TERMS } from '../domain/legal';
import { MEAL_LABELS } from '../domain/meals';
import { glassesLeft, REMINDER_LEAD_MINUTES, REMINDER_MEALS, WATER_END_HOUR, WATER_START_HOUR, type ReminderSettings } from '../domain/reminders';
import { ReminderTimesSheet } from './ReminderTimesSheet';
import type { Profile } from '../domain/types';
import type { VoiceName } from '../domain/voice';
import type { BackupStatus, CloudAccount } from '../useCloudAccount';
import { CoachVoiceField } from './CoachVoiceField';
import { HeaderMenu } from './HeaderMenu';
import { HelpSheet } from './HelpSheet';
import { LegalSheet } from './LegalSheet';
import { ControlRow, Field, InfoRow, ToggleRow } from './SettingsRows';
import { VoiceCommandsSheet } from './VoiceCommandsSheet';
import { VoiceNameField } from './VoiceNameField';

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
  coachVoice: string | null;
  onCoachVoiceChange: (uri: string) => void;
  voiceAutoStart: boolean;
  onVoiceAutoStartChange: (on: boolean) => void;
  account: CloudAccount;
  /** Entrega en un archivo todo lo que la app guarda de la persona. */
  onExport: () => Promise<void>;
  /**
   * Con cuenta: la elimina con todo lo respaldado, tras volver a entrar (con Google o con la clave `password`).
   * Sin cuenta (navegador): borra los datos del teléfono.
   */
  onDelete: (password?: string) => Promise<void>;
  /** Vuelve a mostrar los recorridos de la guía, partiendo por el inicio. */
  onReplayGuide: () => void;
  onBack: () => void;
}

const BACKUP_TEXT: Record<BackupStatus, string> = {
  syncing: 'Respaldando…',
  saved: 'Respaldado. Si cambias de teléfono, entra con esta misma cuenta.',
  error: 'No se pudo respaldar. Revisa tu conexión; se reintenta con el próximo cambio.',
};

/** Cómo funciona la app (unidad, avisos, voz); los textos legales y borrar la cuenta van en el menú de tres puntos. */
export function SettingsScreen(props: SettingsScreenProps) {
  const { profile, preferences, unit, onPreferencesChange, onUnitChange, reminders, onRemindersChange, voiceName, onVoiceNameChange, coachVoice, onCoachVoiceChange } =
    props;
  const { voiceAutoStart, onVoiceAutoStartChange, account, onExport, onDelete, onReplayGuide, onBack } = props;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [password, setPassword] = useState('');
  const [reading, setReading] = useState<'terms' | 'privacy' | 'help'>();
  const [showingCommands, setShowingCommands] = useState(false);
  const [editingTimes, setEditingTimes] = useState(false);
  /** Si el teléfono tiene bloqueados los avisos de la app, ningún recordatorio llega. */
  const [notifications, setNotifications] = useState<NotificationsState>();
  useEffect(() => {
    notificationsState().then(setNotifications, () => undefined);
  }, []);
  useBack(onBack);

  const [exportError, setExportError] = useState<string>();
  const exportAll = async () => {
    setExportError(undefined);
    try {
      await onExport();
    } catch {
      setExportError('No se pudo crear el archivo con tus datos. Intenta de nuevo.');
    }
  };
  const deleteLabel = account.user ? 'Eliminar mi cuenta' : 'Borrar mis datos';
  const asksPassword = account.user !== null && !account.user.google;
  const remove = async () => {
    setWorking(true);
    setError(undefined);
    try {
      await onDelete(asksPassword ? password : undefined);
    } catch (caught) {
      if (!isSignInCanceled(caught)) setError(cloudErrorMessage(caught));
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
        <HeaderMenu
          title="Más opciones"
          subtitle={`Lee las condiciones de uso y cómo cuidamos tus datos, descarga una copia de todo lo que has registrado o ${account.user ? 'elimina tu cuenta y todo lo guardado' : 'borra lo guardado en este teléfono'}. En «Cómo usar FitCoach» tienes la ayuda de cada sección, y con la guía vuelves a recorrer Entrenamiento y la sesión.`}
          options={[
            { icon: 'document', label: 'Términos y condiciones', onSelect: () => setReading('terms') },
            { icon: 'shield', label: 'Política de privacidad', onSelect: () => setReading('privacy') },
            { icon: 'download', label: 'Exportar mis datos', onSelect: () => void exportAll() },
            { icon: 'trash', label: deleteLabel, onSelect: () => setConfirmingDelete(true) },
            { icon: 'help', label: 'Cómo usar FitCoach', onSelect: () => setReading('help') },
            { icon: 'refresh', label: 'Ver la guía otra vez', onSelect: onReplayGuide },
          ]}
        />
      </header>
      {exportError && <p className="banner">{exportError}</p>}

      {account.user && (
        <Field title="Cuenta">
          <InfoRow icon="user">
            <span className="item-text">{account.user.email ?? account.user.name ?? 'Tu cuenta'}</span>
            <span className="muted small">{BACKUP_TEXT[account.status]}</span>
          </InfoRow>
        </Field>
      )}

      <Field title="Entrenamiento">
        <ul className="row-list">
          <li>
            <ControlRow icon="dumbbell" title="Unidad de peso">
              <UnitToggle unit={unit} onChange={onUnitChange} />
            </ControlRow>
          </li>
          <li>
            <ToggleRow
              icon="help"
              title="Preguntar ¿Cómo llegas hoy?"
              on={preferences.askDayCheck}
              onToggle={() => onPreferencesChange({ ...preferences, askDayCheck: !preferences.askDayCheck })}
            />
          </li>
        </ul>
      </Field>

      <Field title="Recordatorios">
        {notifications === 'denied' && (
          <p className="banner">Los avisos están bloqueados en este teléfono. Actívalos en Ajustes del teléfono › Aplicaciones › FitCoach › Notificaciones.</p>
        )}
        <ul className="row-list">
          <li>
            <ToggleRow
              icon="calendar"
              title="Entrenamiento"
              detail={`${REMINDER_LEAD_MINUTES} minutos antes de las ${reminders.trainingTime}, los días que te toca, y el control cada 4 semanas`}
              on={reminders.training}
              onToggle={() => onRemindersChange({ ...reminders, training: !reminders.training })}
            />
          </li>
          <li>
            <ToggleRow
              icon="meal"
              title="Comidas"
              detail={`${REMINDER_LEAD_MINUTES} minutos antes de tu ${REMINDER_MEALS.map((meal) => MEAL_LABELS[meal].toLowerCase()).join(', ')}, para que la anotes. Si ya la anotaste, no aviso`}
              on={reminders.meals}
              onToggle={() => onRemindersChange({ ...reminders, meals: !reminders.meals })}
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
          <li>
            <InfoRow icon="clock" action={{ label: 'Cambiar', onClick: () => setEditingTimes(true) }}>
              <span className="item-text">Horarios de los avisos</span>
              <span className="muted small">
                Entrenamiento {reminders.trainingTime} · {REMINDER_MEALS.map((meal) => reminders.mealTimes[meal]).join(', ')}
              </span>
            </InfoRow>
          </li>
        </ul>
      </Field>

      <Field title="Control por voz">
        <ul className="row-list">
          <li className="card settings-card">
            <VoiceNameField name={voiceName} onChange={onVoiceNameChange} />
            <CoachVoiceField voice={coachVoice} onChange={onCoachVoiceChange} />
          </li>
          <li>
            <ToggleRow
              icon="mic"
              title="Encender al abrir la app"
              detail="El coach te escucha en cada sesión sin tocar el micrófono. Al salir de la app se apaga."
              on={voiceAutoStart}
              onToggle={() => onVoiceAutoStartChange(!voiceAutoStart)}
            />
          </li>
          <li>
            <InfoRow icon="mic" action={{ label: 'Ver', onClick: () => setShowingCommands(true) }}>
              <span className="item-text">Órdenes de voz</span>
              <span className="muted small">Todo lo que le puedes decir al coach</span>
            </InfoRow>
          </li>
        </ul>
      </Field>

      {editingTimes && <ReminderTimesSheet settings={reminders} onChange={onRemindersChange} onClose={() => setEditingTimes(false)} />}
      {showingCommands && <VoiceCommandsSheet name={voiceName} onClose={() => setShowingCommands(false)} />}
      {reading === 'terms' && <LegalSheet title="Términos y condiciones" sections={TERMS} onClose={() => setReading(undefined)} />}
      {reading === 'privacy' && <LegalSheet title="Política de privacidad" sections={PRIVACY} onClose={() => setReading(undefined)} />}
      {reading === 'help' && <HelpSheet voiceName={voiceName} onClose={() => setReading(undefined)} />}

      {confirmingDelete && (
        <Sheet
          title={deleteLabel}
          subtitle={
            account.user
              ? `Se borran tu cuenta, todo lo respaldado y los datos de este teléfono: perfil, entrenamientos y agua. No se puede deshacer. Para confirmar que eres tú, ${asksPassword ? 'escribe tu clave' : 'elige de nuevo tu cuenta de Google'}.`
              : 'Se borran tu perfil, tus entrenamientos y tu registro de agua de este teléfono. No se puede deshacer.'
          }
          onClose={() => setConfirmingDelete(false)}
          closeLabel="Cancelar"
          action={<ActionButton icon="check" label={working ? 'Eliminando…' : 'Eliminar todo'} width="grow" disabled={working} onClick={() => void remove()} />}
        >
          {asksPassword && (
            <label className="field">
              <span className="eyebrow">Clave</span>
              <input
                className="text-field"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
          )}
          {error && <p className="banner">{error}</p>}
        </Sheet>
      )}
    </div>
  );
}
