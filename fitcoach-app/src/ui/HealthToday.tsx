import { Icon } from '@fitcore/brand/Icons';
import { isSameDay } from '@fitcore/training/domain/history';
import { activeDuration } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import { Stat } from '@fitcore/training/ui/Stat';
import { sessionKcal } from '../domain/calories';
import { GLASS_ML, restingKcal, waterGoalMl } from '../domain/health';
import type { Profile } from '../domain/types';

const WATER_STEPS = [GLASS_ML, 2 * GLASS_ML];

interface HealthTodayProps {
  profile: Profile;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
  now: number;
  history: Session[];
  waterMl: number;
  onAddWater: (ml: number) => void;
}

/** La salud del día bajo el entrenamiento: calorías (reposo y sesiones de hoy) y agua. */
export function HealthToday({ profile, today, now, history, waterMl, onAddWater }: HealthTodayProps) {
  const trainingKcal = history
    .filter((session) => isSameDay(new Date(now), session.startedAt))
    .reduce((total, session) => total + sessionKcal(session.placeId, activeDuration(session, now), profile.weightKg), 0);
  const resting = restingKcal(profile, today);
  const waterGoal = waterGoalMl(profile);
  const percent = Math.min(100, Math.round((waterMl / waterGoal) * 100));

  return (
    <section className="exercise-section">
      <h2 className="section-title">Tu salud hoy</h2>
      <div className="stats health-stats">
        <Stat icon="flame" value={resting + trainingKcal} label="kcal que gastas hoy" />
        <Stat icon="dumbbell" value={trainingKcal} label="kcal entrenando" />
      </div>
      <div className="card health-water">
        <div className="health-water-head">
          <span className="item-text with-icon">
            <Icon name="drop" />
            Agua
          </span>
          <span className="muted small">
            {(waterMl / 1000).toLocaleString('es-CL')} de {(waterGoal / 1000).toLocaleString('es-CL')} litros
          </span>
        </div>
        <div className="progress water-progress" aria-label={`Agua ${percent}% de la meta`}>
          <span className="progress-track">
            <i style={{ width: `${percent}%` }} />
          </span>
          <span className="item-text">{percent}%</span>
        </div>
        {waterMl >= waterGoal ? (
          <p className="muted small">¡Cumpliste tu meta de agua de hoy!</p>
        ) : (
          <p className="muted small">
            Te faltan {Math.ceil((waterGoal - waterMl) / GLASS_ML)} vasos de {GLASS_ML} ml.
          </p>
        )}
        <div className="pills">
          {WATER_STEPS.map((ml) => (
            <button key={ml} type="button" className="pill" onClick={() => onAddWater(ml)}>
              +{ml} ml
            </button>
          ))}
        </div>
      </div>
      <p className="banner">Gasto en reposo estimado: {resting} kcal al día. Las calorías son estimaciones, no consejo médico.</p>
    </section>
  );
}
