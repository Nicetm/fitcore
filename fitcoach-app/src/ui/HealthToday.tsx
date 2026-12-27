import { Icon } from '@fitcore/brand/Icons';
import type { Session } from '@fitcore/training/domain/types';
import { Stat } from '@fitcore/training/ui/Stat';
import { trainingKcalOn } from '../domain/calories';
import { GLASS_ML, restingKcal, waterGoalMl } from '../domain/health';
import { totalOf, type FoodEntry } from '../domain/meals';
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
  /** Lo anotado hoy en Comidas. */
  foodEntries: FoodEntry[];
}

/**
 * La salud del día: lo consumido frente a lo gastado (reposo y sesiones de hoy), con su balance,
 * y el avance de la meta de agua, que se suma desde los avisos.
 */
export function HealthToday({ profile, today, now, history, activeSession, waterMl, foodEntries }: HealthTodayProps) {
  const trainingKcal = trainingKcalOn(history, activeSession, now, profile.weightKg);
  const resting = restingKcal(profile, today);
  const spent = resting + trainingKcal;
  const nutrition = totalOf(foodEntries);
  const consumed = Math.round(nutrition.kcal);
  const balance = consumed - spent;
  const waterGoal = waterGoalMl(profile);
  /** El registro llega hasta la meta: lo que tome de más no cuenta. */
  const drunk = Math.min(waterMl, waterGoal);
  const percent = Math.round((drunk / waterGoal) * 100);

  return (
    <section className="exercise-section">
      <h2 className="section-title">Tu salud hoy</h2>
      <p className="banner">
        Lo que comes frente a lo que gastas: tu cuerpo en reposo en 24 horas ({resting.toLocaleString('es-CL')} kcal) más lo que entrenes hoy. Son
        estimaciones con valores de la base del USDA, no consejo médico ni nutricional.
      </p>
      <div className="stats health-stats">
        <Stat icon="meal" value={consumed.toLocaleString('es-CL')} label="kcal consumidas" />
        <Stat icon="flame" value={spent.toLocaleString('es-CL')} label="kcal gastadas" />
      </div>
      <div className="card meal-balance">
        <span className="item-text">
          Balance: {balance > 0 ? '+' : ''}
          {balance.toLocaleString('es-CL')} kcal
        </span>
        <span className="muted small">
          {balance > 0 ? 'Comiste más de lo que gastaste.' : balance < 0 ? 'Gastaste más de lo que comiste.' : 'Comiste lo mismo que gastaste.'} Gastadas:{' '}
          {resting.toLocaleString('es-CL')} en reposo + {trainingKcal.toLocaleString('es-CL')} entrenando. Proteína:{' '}
          {nutrition.protein.toLocaleString('es-CL', { maximumFractionDigits: 1 })} g.
        </span>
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
    </section>
  );
}
