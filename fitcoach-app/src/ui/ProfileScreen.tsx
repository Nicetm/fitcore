import { EQUIPMENT_LABELS, ZONE_LABELS } from '@fitcore/shared/catalog';
import { formatLongDate } from '@fitcore/shared/membership';
import { describeWeekdays, GOAL_LABELS } from '@fitcore/shared/plan';
import { useState } from 'react';
import { PLACE_LABELS } from '../domain/places';
import { ageOn, restingKcal, waterGoalMl } from '../domain/health';
import type { Profile } from '../domain/types';
import { Sheet } from './Sheet';

interface ProfileScreenProps {
  profile: Profile;
  today: string;
  onEdit: () => void;
  onDeleteAll: () => void;
}

/** Lo que el usuario le contó a su coach, para revisarlo y cambiarlo. */
export function ProfileScreen({ profile, today, onEdit, onDeleteAll }: ProfileScreenProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <div className="screen">
      <header className="row">
        <h1 className="title">Perfil</h1>
        <button type="button" className="text-button" onClick={onEdit}>
          Editar
        </button>
      </header>

      <section className="card">
        <strong>{profile.name}</strong>
        <span className="muted small">
          {profile.sex === 'mujer' ? 'Mujer' : 'Hombre'} · {ageOn(profile.birthDate, today)} años (nació el {formatLongDate(profile.birthDate)})
        </span>
        <span className="muted small">
          {profile.weightKg.toLocaleString('es-CL')} kg · {profile.heightCm} cm
        </span>
        <span className="muted small">
          Gasto en reposo: {restingKcal(profile, today)} kcal al día · agua: {(waterGoalMl(profile) / 1000).toLocaleString('es-CL')} litros al día
        </span>
      </section>

      <section className="card">
        <p className="eyebrow">Objetivo</p>
        <strong>{GOAL_LABELS[profile.goal]}</strong>
      </section>

      <section className="card">
        <p className="eyebrow">Dónde entrenas</p>
        {profile.practices.map((practice) => (
          <div key={practice.place} className="row">
            <strong>{PLACE_LABELS[practice.place]}</strong>
            <span className="muted small">{describeWeekdays(practice.days)}</span>
          </div>
        ))}
      </section>

      {profile.practices.some((practice) => practice.place === 'casa') && (
        <section className="card">
          <p className="eyebrow">Equipo en casa</p>
          <span>
            {profile.homeEquipment.length === 0 ? 'Solo tu peso corporal' : profile.homeEquipment.map((item) => EQUIPMENT_LABELS[item]).join(', ')}
          </span>
        </section>
      )}

      <section className="card">
        <p className="eyebrow">Zonas a cuidar</p>
        <span>{profile.careZones.length === 0 ? 'Ninguna' : profile.careZones.map((zone) => ZONE_LABELS[zone]).join(', ')}</span>
      </section>

      <button type="button" className="button ghost block" onClick={() => setConfirmingDelete(true)}>
        Borrar mis datos
      </button>

      {confirmingDelete && (
        <Sheet title="Borrar mis datos" onClose={() => setConfirmingDelete(false)}>
          <p className="muted">Se borran tu perfil, tus actividades y tu registro de agua de este teléfono. No se puede deshacer.</p>
          <button type="button" className="button block" onClick={onDeleteAll}>
            Borrar todo
          </button>
          <button type="button" className="button ghost block" onClick={() => setConfirmingDelete(false)}>
            Cancelar
          </button>
        </Sheet>
      )}
    </div>
  );
}
