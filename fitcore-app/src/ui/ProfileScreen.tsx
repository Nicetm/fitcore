import { formatLongDate } from '@fitcore/shared/membership';
import { useState, type ReactNode } from 'react';
import { useAccount } from '../account/AccountGate';
import { getExercise } from '../domain/exercises';
import { createPlace } from '../domain/profile';
import type { Place, PlaceKind, Profile, WeightUnit } from '../domain/types';
import { OptionCards, Pills, toggleValue } from './Choices';
import { EquipmentPicker } from './EquipmentPicker';
import {
  DAYS_OPTIONS,
  EQUIPMENT_LABELS,
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  MINUTES_OPTIONS,
  PLACE_KIND_LABELS,
  PLACE_KIND_OPTIONS,
  ZONE_LABELS,
  ZONES,
} from './labels';
import { Sheet } from './Sheet';
import { UnitToggle } from './UnitToggle';

interface ProfileScreenProps {
  profile: Profile;
  unit: WeightUnit;
  onChange: (profile: Profile) => void;
  onUnitChange: (unit: WeightUnit) => void;
}

/** Datos permanentes del usuario. Lo que pasa solo hoy se indica al empezar o durante la sesión. */
export function ProfileScreen({ profile, unit, onChange, onUnitChange }: ProfileScreenProps) {
  const { account, signOut } = useAccount();
  const [editingId, setEditingId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const update = (change: Partial<Profile>) => onChange({ ...profile, ...change });
  const editing = profile.places.find((place) => place.id === editingId);

  const savePlace = (place: Place) => update({ places: profile.places.map((current) => (current.id === place.id ? place : current)) });

  const removePlace = (place: Place) => {
    const places = profile.places.filter((current) => current.id !== place.id);
    update({ places, activePlaceId: profile.activePlaceId === place.id ? places[0].id : profile.activePlaceId });
    setEditingId(undefined);
  };

  const addPlace = (kind: PlaceKind) => {
    const place = createPlace(kind);
    update({ places: [...profile.places, place] });
    setAdding(false);
    setEditingId(place.id);
  };

  return (
    <div className="screen profile">
      <header className="profile-header">
        <h1 className="title">Perfil</h1>
        <UnitToggle unit={unit} onChange={onUnitChange} />
      </header>

      <Field title="Objetivo">
        <OptionCards options={GOAL_OPTIONS} value={profile.goal} onChange={(goal) => update({ goal })} />
      </Field>

      <Field title="Experiencia con pesas">
        <OptionCards options={EXPERIENCE_OPTIONS} value={profile.experience} onChange={(experience) => update({ experience })} />
      </Field>

      <Field title="Días por semana">
        <OptionCards
          columns={3}
          options={DAYS_OPTIONS.map((days) => ({ value: days, label: `${days} días` }))}
          value={profile.daysPerWeek}
          onChange={(daysPerWeek) => update({ daysPerWeek })}
        />
      </Field>

      <Field title="Tiempo por sesión">
        <OptionCards
          columns={4}
          options={MINUTES_OPTIONS}
          value={profile.minutes}
          onChange={(minutes) => update({ minutes })}
        />
      </Field>

      <Field title="Lugares y equipo">
        {profile.places.map((place) => (
          <div key={place.id} className={place.id === profile.activePlaceId ? 'place-card is-on' : 'place-card'}>
            <div className="place-text">
              <strong>
                {place.name}
                {place.id === profile.activePlaceId && <span className="tag"> · en uso</span>}
              </strong>
              <span className="muted small">
                {place.equipment.length === 0 ? 'Solo peso corporal' : place.equipment.map((item) => EQUIPMENT_LABELS[item]).join(', ')}
              </span>
            </div>
            <button type="button" className="text-button" onClick={() => setEditingId(place.id)}>
              Editar
            </button>
          </div>
        ))}
        <button type="button" className="button button-ghost button-block" onClick={() => setAdding(true)}>
          + Agregar lugar
        </button>
      </Field>

      <Field title="Zonas a cuidar" hint="Lesiones o molestias permanentes: evitaremos siempre los ejercicios que cargan esa zona. Si es algo de un día, indícalo al empezar la sesión. Esto no reemplaza la indicación de un profesional de la salud.">
        <Pills
          options={ZONES.map((zone) => ({ value: zone, label: ZONE_LABELS[zone] }))}
          selected={profile.careZones}
          onToggle={(zone) => update({ careZones: toggleValue(profile.careZones, zone) })}
        />
      </Field>

      {profile.excluded.length > 0 && (
        <Field title="Ejercicios que no quieres">
          {profile.excluded.map((id) => (
            <div key={id} className="place-card">
              <span>{getExercise(id)?.name ?? id}</span>
              <button type="button" className="text-button" onClick={() => update({ excluded: profile.excluded.filter((current) => current !== id) })}>
                Volver a incluir
              </button>
            </div>
          ))}
        </Field>
      )}

      <Field title="Antes de entrenar">
        <button
          type="button"
          className={profile.askDayCheck ? 'toggle-row is-on' : 'toggle-row'}
          aria-pressed={profile.askDayCheck}
          onClick={() => update({ askDayCheck: !profile.askDayCheck })}
        >
          <span>Preguntar «¿Cómo llegas hoy?»</span>
          <span className="switch" aria-hidden="true" />
        </button>
      </Field>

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

      {adding && (
        <Sheet title="¿Qué lugar agregas?" onClose={() => setAdding(false)}>
          <div className="sheet-body">
            <OptionCards options={PLACE_KIND_OPTIONS} value={undefined} onChange={addPlace} />
          </div>
        </Sheet>
      )}

      {editing && (
        <PlaceSheet
          place={editing}
          canRemove={profile.places.length > 1}
          onChange={savePlace}
          onRemove={() => removePlace(editing)}
          onClose={() => setEditingId(undefined)}
        />
      )}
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

interface PlaceSheetProps {
  place: Place;
  canRemove: boolean;
  onChange: (place: Place) => void;
  onRemove: () => void;
  onClose: () => void;
}

function PlaceSheet({ place, canRemove, onChange, onRemove, onClose }: PlaceSheetProps) {
  return (
    <Sheet title={place.name} eyebrow={PLACE_KIND_LABELS[place.kind]} subtitle="Equipo disponible en este lugar." onClose={onClose}>
      <div className="sheet-body">
        <EquipmentPicker kind={place.kind} equipment={place.equipment} onChange={(equipment) => onChange({ ...place, equipment })} />
      </div>
      <div className="sheet-actions">
        {canRemove && (
          <button type="button" className="button button-ghost" onClick={onRemove}>
            Eliminar
          </button>
        )}
        <button type="button" className="button button-primary button-grow" onClick={onClose}>
          Listo
        </button>
      </div>
    </Sheet>
  );
}
