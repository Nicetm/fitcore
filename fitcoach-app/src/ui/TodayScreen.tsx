import { Icon } from '@fitcore/brand/Icons';
import { formatLongDate } from '@fitcore/shared/membership';
import { WEEKDAY_SHORT } from '@fitcore/shared/plan';
import { useState } from 'react';
import { DISCIPLINE_LABELS, INTENSITY_LABELS } from '../domain/disciplines';
import { restingKcal, waterGoalMl } from '../domain/health';
import type { Activity, Discipline, Profile } from '../domain/types';
import { activitiesOn, plannedOn, weekdayOfDay, weekOf, weekProgress } from '../domain/week';
import { ActivitySheet } from './ActivitySheet';

const WATER_STEPS = [250, 500];

interface TodayScreenProps {
  profile: Profile;
  today: string;
  activities: Activity[];
  waterMl: number;
  onAddActivity: (activity: Activity) => void;
  onRemoveActivity: (id: string) => void;
  onAddWater: (ml: number) => void;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  return hour < 20 ? 'Buenas tardes' : 'Buenas noches';
}

/** Qué toca hoy, lo que lleva hecho y la salud del día: calorías gastadas y agua. */
export function TodayScreen({ profile, today, activities, waterMl, onAddActivity, onRemoveActivity, onAddWater }: TodayScreenProps) {
  const [registering, setRegistering] = useState<Discipline | 'libre'>();
  const week = weekOf(today);
  const planned = plannedOn(profile.practices, today);
  const doneToday = activitiesOn(activities, today);
  const doneDisciplines = new Set(doneToday.map((activity) => activity.discipline));
  const activityKcal = doneToday.reduce((total, activity) => total + activity.kcal, 0);
  const resting = restingKcal(profile, today);
  const waterGoal = waterGoalMl(profile);
  const progress = weekProgress(profile.practices, activities, week);

  return (
    <div className="screen">
      <header className="stack">
        <p className="eyebrow">{formatLongDate(today)}</p>
        <h1 className="title">
          {greeting()}, {profile.name.split(' ')[0]}
        </h1>
      </header>

      <div className="week">
        {week.map((day) => {
          const due = plannedOn(profile.practices, day);
          const done = due.length > 0 && due.every((discipline) => activitiesOn(activities, day).some((activity) => activity.discipline === discipline));
          return (
            <div key={day} className={['week-day', day === today && 'is-today', done && 'is-done'].filter(Boolean).join(' ')}>
              <span>{WEEKDAY_SHORT[weekdayOfDay(day)]}</span>
              <strong>{Number(day.slice(8))}</strong>
              <span className="week-dots" aria-label={`${due.length} deportes`}>
                {due.map((discipline) => (
                  <i key={discipline} />
                ))}
              </span>
            </div>
          );
        })}
      </div>

      <section className="card">
        <p className="eyebrow">Hoy te toca</p>
        {planned.length === 0 ? (
          <p className="muted">Día de descanso. Si igual te moviste, regístralo.</p>
        ) : (
          planned.map((discipline) => (
            <div key={discipline} className="row">
              <strong>{DISCIPLINE_LABELS[discipline]}</strong>
              {doneDisciplines.has(discipline) ? (
                <span className="badge done">Hecho</span>
              ) : (
                <button type="button" className="text-button" onClick={() => setRegistering(discipline)}>
                  Registrar
                </button>
              )}
            </div>
          ))
        )}
        <button type="button" className="button ghost block" onClick={() => setRegistering('libre')}>
          <Icon name="plus" />
          Registrar otra actividad
        </button>
      </section>

      <div className="stats">
        <div className="stat">
          <span className="row">
            <strong>
              {progress.done}/{progress.planned}
            </strong>
            <Icon name="calendar" />
          </span>
          <span className="muted small">sesiones esta semana</span>
        </div>
        <div className="stat">
          <span className="row">
            <strong>{resting + activityKcal}</strong>
            <Icon name="flame" />
          </span>
          <span className="muted small">kcal que gastas hoy</span>
        </div>
        <div className="stat">
          <span className="row">
            <strong>{activityKcal}</strong>
            <Icon name="dumbbell" />
          </span>
          <span className="muted small">kcal en actividades</span>
        </div>
      </div>

      <section className="card">
        <div className="row">
          <p className="eyebrow with-icon">
            <Icon name="drop" />
            Agua
          </p>
          <span className="small">
            {(waterMl / 1000).toLocaleString('es-CL')} de {(waterGoal / 1000).toLocaleString('es-CL')} litros
          </span>
        </div>
        <div className="progress" aria-hidden="true">
          <i style={{ width: `${Math.min(100, (waterMl / waterGoal) * 100)}%` }} />
        </div>
        <div className="chips">
          {WATER_STEPS.map((ml) => (
            <button key={ml} type="button" className="chip" onClick={() => onAddWater(ml)}>
              +{ml} ml
            </button>
          ))}
        </div>
      </section>

      {doneToday.length > 0 && (
        <section className="card">
          <p className="eyebrow">Lo que hiciste hoy</p>
          {doneToday.map((activity) => (
            <div key={activity.id} className="row">
              <span className="stack">
                <strong>{DISCIPLINE_LABELS[activity.discipline]}</strong>
                <span className="muted small">
                  {activity.minutes} min · {INTENSITY_LABELS[activity.intensity].toLowerCase()}
                  {activity.distanceKm !== undefined && ` · ${activity.distanceKm.toLocaleString('es-CL')} km`} · {activity.kcal} kcal
                </span>
              </span>
              <button type="button" className="text-button" onClick={() => onRemoveActivity(activity.id)}>
                Quitar
              </button>
            </div>
          ))}
        </section>
      )}

      <p className="notice">
        Gasto en reposo estimado: {resting} kcal al día. Las calorías son estimaciones, no consejo médico.
      </p>

      {registering && (
        <ActivitySheet
          suggested={registering === 'libre' ? undefined : registering}
          day={today}
          weightKg={profile.weightKg}
          onSave={(activity) => {
            onAddActivity(activity);
            setRegistering(undefined);
          }}
          onClose={() => setRegistering(undefined)}
        />
      )}
    </div>
  );
}
