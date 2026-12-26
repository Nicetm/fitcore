import { Icon } from '@fitcore/brand/Icons';
import { EQUIPMENT_LABELS, ZONE_LABELS } from '@fitcore/shared/catalog';
import { formatLongDate } from '@fitcore/shared/membership';
import { describeWeekdays, GOAL_LABELS, PLACE_LABELS } from '@fitcore/shared/plan';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { ageOn, restingKcal, waterGoalMl } from '../domain/health';
import { CARDIO_MACHINE_LABELS, CARDIO_ORDER_LABELS, EXPERIENCE_LABELS, TRAINING_LABELS } from '../domain/labels';
import type { Profile } from '../domain/types';
import type { ProfileSection } from './Onboarding';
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
}

/** Lo que el usuario le contó a su coach, para revisarlo y cambiarlo; con eso la app arma el plan. */
export function ProfileScreen({ profile, today, avatar, accountPhoto, onAvatarChange, onEdit, onOpenSettings }: ProfileScreenProps) {
  // El equipo de casa es para las pesas.
  const trainsAtHome = profile.training !== 'cardio' && profile.practices.some((practice) => practice.place === 'casa');

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <button type="button" className="icon-button" aria-label="Ajustes" onClick={onOpenSettings}>
          <Icon name="settings" size="md" />
        </button>
      </header>

      <div className="profile-identity">
        <ProfileAvatar name={profile.name} avatar={avatar} accountPhoto={accountPhoto} onChange={onAvatarChange} />
        <strong className="item-text">{profile.name}</strong>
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
        <ActionButton icon="arrow-right" label="Cambiar mi plan" onClick={() => onEdit('plan')} />
      </Field>
    </div>
  );
}
