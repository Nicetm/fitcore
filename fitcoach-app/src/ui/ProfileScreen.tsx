import { EQUIPMENT_LABELS, ZONE_LABELS } from '@fitcore/shared/catalog';
import { formatLongDate } from '@fitcore/shared/membership';
import { describeWeekdays, GOAL_LABELS, PLACE_LABELS, WEEKDAY_LABELS } from '@fitcore/shared/plan';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { ageOn, restingKcal, waterGoalMl } from '../domain/health';
import { CARDIO_MACHINE_LABELS, CARDIO_ORDER_LABELS, EXPERIENCE_LABELS, TRAINING_LABELS } from '../domain/labels';
import { focusesName } from '../domain/plan';
import { capitalize } from '@fitcore/training/ui/format';
import type { Profile } from '../domain/types';
import type { ProfileSection } from './Onboarding';
import { useState } from 'react';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { cloudErrorMessage, UnsavedDataError } from '../cloud';
import { HeaderMenu } from './HeaderMenu';
import { ProfileAvatar } from './ProfileAvatar';
import { Field, InfoRow } from './SettingsRows';

interface ProfileScreenProps {
  profile: Profile;
  today: string;
  avatar: string | null;
  accountPhoto: string | null;
  onAvatarChange: (avatar: string | null) => void;
  onEdit: (section: ProfileSection) => void;
  onOpenSettings: () => void;
  /** Nombre de la sesión de hoy sin terminar: al salir se pregunta si se retoma luego o queda terminada. */
  unfinishedSession?: string;
  /**
   * Respalda (con la sesión sin terminar en pausa si `keepSession`; si no, terminada) y sale de la cuenta dejando el
   * teléfono sin datos. Si no se pudo respaldar falla con `UnsavedDataError`, salvo con `force`. Sin cuenta
   * (navegador) no se ofrece.
   */
  onSignOut?: (force: boolean, keepSession: boolean) => Promise<void>;
}

/** Lo que el usuario le contó a su coach, para revisarlo y cambiarlo; con eso la app arma el plan. */
export function ProfileScreen(props: ProfileScreenProps) {
  const { profile, today, avatar, accountPhoto, onAvatarChange, onEdit, onOpenSettings, unfinishedSession, onSignOut } = props;
  const [signOutError, setSignOutError] = useState<string>();
  /**
   * Confirmación de cerrar sesión: la normal, la pregunta por la sesión sin terminar o, si no se pudo respaldar, el
   * aviso de que se pierde (`unsaved`, con lo elegido para la sesión en `keepSession`).
   */
  const [confirmingSignOut, setConfirmingSignOut] = useState<{ unsaved?: UnsavedDataError; keepSession: boolean }>();
  const [signingOut, setSigningOut] = useState(false);
  const signOut = async (force: boolean, keepSession: boolean) => {
    if (!onSignOut) return;
    setSignOutError(undefined);
    setSigningOut(true);
    try {
      await onSignOut(force, keepSession);
    } catch (caught) {
      if (caught instanceof UnsavedDataError) setConfirmingSignOut({ unsaved: caught, keepSession });
      else {
        setConfirmingSignOut(undefined);
        setSignOutError(cloudErrorMessage(caught));
      }
    }
    setSigningOut(false);
  };
  // El equipo de casa es para las pesas.
  const trainsAtHome = profile.training !== 'cardio' && profile.practices.some((practice) => practice.place === 'casa');

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <HeaderMenu
          title="Más opciones"
          options={[
            { label: 'Ajustes', onSelect: onOpenSettings },
            ...(onSignOut ? [{ label: 'Cerrar sesión', onSelect: () => setConfirmingSignOut({ keepSession: true }) }] : []),
          ]}
        />
      </header>
      {signOutError && <p className="banner">{signOutError}</p>}

      <div className="card profile-identity">
        <ProfileAvatar name={profile.name} avatar={avatar} accountPhoto={accountPhoto} onChange={onAvatarChange} />
        <span className="row-main row-stack">
          <strong className="profile-name">{profile.name}</strong>
          <span className="muted small">
            {GOAL_LABELS[profile.goal]} · {TRAINING_LABELS[profile.training].toLowerCase()}
          </span>
        </span>
      </div>

      <Field title="Tus datos">
        <InfoRow icon="user" action={{ label: 'Editar', onClick: () => onEdit('datos') }}>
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
          {profile.training !== 'cardio' && (
            <li>
              <InfoRow icon="chart">
                <span className="item-text">{EXPERIENCE_LABELS[profile.experience]}</span>
                <span className="muted small">Experiencia con pesas</span>
              </InfoRow>
            </li>
          )}
          <li>
            <InfoRow icon="flame">
              <span className="item-text">{TRAINING_LABELS[profile.training]}</span>
              <span className="muted small">
                {profile.training === 'pesas'
                  ? 'Qué entrenas'
                  : `${CARDIO_MACHINE_LABELS[profile.cardioMachine]}${profile.training === 'ambos' ? ` · ${CARDIO_ORDER_LABELS[profile.cardioOrder].toLowerCase()}` : ''}`}
              </span>
            </InfoRow>
          </li>
          {profile.practices.map((practice) => (
            <li key={practice.place}>
              <InfoRow icon={practice.place === 'gimnasio' ? 'dumbbell' : 'home'}>
                <span className="item-text">{PLACE_LABELS[practice.place]}</span>
                <span className="muted small">
                  {profile.training === 'cardio'
                    ? describeWeekdays(practice.days.map(({ day }) => day))
                    : practice.days.map(({ day, focuses }) => `${capitalize(WEEKDAY_LABELS[day])}: ${focusesName(focuses).toLowerCase()}`).join(' · ')}
                </span>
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
        <ActionButton icon="arrow-right" label="Cambiar mi plan" onClick={() => onEdit('plan')} />
      </Field>

      {confirmingSignOut?.unsaved ? (
        <Sheet
          title="Hay datos sin respaldar"
          subtitle={confirmingSignOut.unsaved.message}
          onClose={() => setConfirmingSignOut(undefined)}
          closeLabel="Cancelar"
          action={
            <ActionButton
              icon="refresh"
              label={signingOut ? 'Respaldando…' : 'Reintentar'}
              width="grow"
              disabled={signingOut}
              onClick={() => void signOut(false, confirmingSignOut.keepSession)}
            />
          }
        >
          <ActionButton variant="ghost" icon="logout" label="Cerrar sesión igual" disabled={signingOut} onClick={() => void signOut(true, confirmingSignOut.keepSession)} />
        </Sheet>
      ) : confirmingSignOut && unfinishedSession ? (
        <Sheet
          title={`No has terminado ${unfinishedSession}`}
          subtitle="¿Quieres guardar tu progreso y retomarla cuando vuelvas a entrar? Si no, queda guardada como terminada con lo que hiciste."
          onClose={() => setConfirmingSignOut(undefined)}
          closeLabel="Cancelar"
          action={
            <>
              <ActionButton icon="check" label={signingOut ? 'Guardando…' : 'Sí'} width="grow" disabled={signingOut} onClick={() => void signOut(false, true)} />
              <ActionButton variant="ghost" icon="stop" label="No" width="grow" disabled={signingOut} onClick={() => void signOut(false, false)} />
            </>
          }
        />
      ) : (
        confirmingSignOut && (
          <Sheet
            title="¿Cerrar sesión?"
            subtitle="Tus datos quedan respaldados en tu cuenta y se borran de este teléfono."
            onClose={() => setConfirmingSignOut(undefined)}
            closeLabel="Cancelar"
            action={
              <ActionButton icon="logout" label={signingOut ? 'Respaldando…' : 'Cerrar sesión'} width="grow" disabled={signingOut} onClick={() => void signOut(false, true)} />
            }
          />
        )
      )}
    </div>
  );
}
