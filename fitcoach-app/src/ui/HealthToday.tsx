import { Icon } from '@fitcore/brand/Icons';
import { isSameDay } from '@fitcore/training/domain/history';
import type { Session } from '@fitcore/training/domain/types';
import { Stat } from '@fitcore/training/ui/Stat';
import { sessionKcal } from '../domain/calories';
import { GLASS_ML, restingKcal, waterGoalMl } from '../domain/health';
import { glassesLeft } from '../domain/reminders';
import type { Profile } from '../domain/types';

interface HealthTodayProps {
  profile: Profile;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
  now: number;
  history: Session[];
  /** Sesión empezada y aún sin terminar, si hay. */
  activeSession?: Session;
  waterMl: number;
}

/** La salud del día: calorías (reposo y sesiones de hoy) y el avance de la meta de agua, que se suma desde los avisos. */
export function HealthToday({ profile, today, now, history, activeSession, waterMl }: HealthTodayProps) {
  // La sesión en curso también suma: si no, entrenando se ven 0 kcal hasta terminar.
  const trainingKcal = [...history, ...(activeSession && !activeSession.finishedAt ? [activeSession] : [])]
    .filter((session) => isSameDay(new Date(now), session.startedAt))
    .reduce((total, session) => total + sessionKcal(session, now, profile.weightKg), 0);
  const resting = restingKcal(profile, today);
  const waterGoal = waterGoalMl(profile);
  /** El registro llega hasta la meta: lo que tome de más no cuenta. */
  const drunk = Math.min(waterMl, waterGoal);
  const percent = Math.round((drunk / waterGoal) * 100);

  return (
    <section className="exercise-section">
      <h2 className="section-title">Tu salud hoy</h2>
      <div className="stats health-stats">
        <Stat icon="flame" value={resting + trainingKcal} label="kcal estimadas del día" />
        <Stat icon="dumbbell" value={trainingKcal} label="kcal entrenando" />
      </div>
      <div className="card health-water">
        <div className="health-water-head">
          <span className="item-text with-icon">
            <Icon name="drop" />
            Agua
          </span>
          <span className="muted small">
            {(drunk / 1000).toLocaleString('es-CL')} de {(waterGoal / 1000).toLocaleString('es-CL')} litros
          </span>
        </div>
        <div className="progress water-progress" aria-label={`Agua ${percent}% de la meta`}>
          <span className="progress-track">
            <i style={{ width: `${percent}%` }} />
          </span>
          <span className="item-text">{percent}%</span>
        </div>
        {drunk >= waterGoal ? (
          <p className="muted small">¡Cumpliste tu meta de agua de hoy!</p>
        ) : (
          <p className="muted small">
            Te faltan {glassesLeft(waterGoal, drunk)} vasos de {GLASS_ML} ml. Te aviso uno a uno a lo largo del día.
          </p>
        )}
      </div>
      <p className="banner">Las kcal del día suman lo que gasta tu cuerpo en reposo en 24 horas ({resting} kcal) y lo que entrenes hoy. Son estimaciones, no consejo
        médico.</p>
    </section>
  );
}
