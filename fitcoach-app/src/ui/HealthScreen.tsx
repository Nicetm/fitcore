import { Icon } from '@fitcore/brand/Icons';
import { GOAL_LABELS } from '@fitcore/shared/plan';
import type { Session } from '@fitcore/training/domain/types';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { Stat } from '@fitcore/training/ui/Stat';
import { useState } from 'react';
import type { BodyCheck } from '../domain/bodyChecks';
import { trainingKcalOn } from '../domain/calories';
import { ACTIVITY_LABELS, ACTIVITY_LEVELS, activityOn, dailyTarget, dayKcal, describeTarget, weekWarning, type DailyTarget } from '../domain/energy';
import { GLASS_ML, waterGoalMl } from '../domain/health';
import { totalOf, type MealLog } from '../domain/meals';
import { glassesLeft } from '../domain/reminders';
import type { ActivityLevel, ActivityLog, Profile } from '../domain/types';
import { Heading } from './Heading';

interface HealthScreenProps {
  profile: Profile;
  /** «AAAA-MM-DD» de hoy en Chile. */
  today: string;
  now: number;
  history: Session[];
  /** Sesión empezada y aún sin terminar, si hay. */
  activeSession?: Session;
  waterMl: number;
  /** Lo anotado en Comidas, por día: hoy para la meta y la semana para el aviso. */
  meals: MealLog;
  activity: ActivityLog;
  checks: BodyCheck[];
  onActivityChange: (day: string, level: ActivityLevel) => void;
}

/** Número entero con separador de miles: «1.256». */
function whole(value: number): string {
  return Math.round(value).toLocaleString('es-CL');
}

/** Avance hacia una meta, con la barra llena hasta el 100 %. */
function GoalBar({ label, done, goal, unit }: { label: string; done: number; goal: number; unit: string }) {
  const percent = goal > 0 ? Math.min(100, Math.round((done / goal) * 100)) : 0;
  return (
    <div className="row-stack">
      <div className="health-water-head">
        <span className="item-text">{label}</span>
        <span className="muted small">
          {whole(done)} de {whole(goal)} {unit}
        </span>
      </div>
      <div className="progress water-progress" aria-label={`${label} ${percent}% de la meta`}>
        <span className="progress-track">
          <i style={{ width: `${percent}%` }} />
        </span>
        <span className="item-text">{percent}%</span>
      </div>
    </div>
  );
}

/** Lo que falta (o sobra) para la meta: con un objetivo de bajar grasa, las calorías son un tope. */
function remainingText(profile: Profile, consumed: number, protein: number, target: DailyTarget): string {
  const kcalLeft = target.kcal - consumed;
  const ceiling = profile.goal === 'bajar_grasa';
  const kcalText =
    kcalLeft > 0
      ? `${ceiling ? 'Te quedan' : 'Te faltan'} ${whole(kcalLeft)} kcal para tu meta.`
      : ceiling && kcalLeft < 0
        ? `Pasaste tu meta por ${whole(-kcalLeft)} kcal.`
        : 'Llegaste a tu meta de calorías.';
  const proteinLeft = target.protein - protein;
  return `${kcalText} ${proteinLeft > 0 ? `Te faltan ${whole(proteinLeft)} g de proteína.` : 'Llegaste a tu proteína.'}`;
}

/**
 * Salud del día: lo gastado (según cómo fue el día y lo entrenado) frente a lo comido, la meta del objetivo, el aviso
 * de la semana cuando lo comido va en contra del objetivo y el agua, que se suma desde los avisos.
 */
export function HealthScreen({ profile, today, now, history, activeSession, waterMl, meals, activity, checks, onActivityChange }: HealthScreenProps) {
  const [choosing, setChoosing] = useState(false);
  const level = activityOn(profile, activity, today);
  const dayPart = dayKcal(profile, today, level);
  const trainingKcal = trainingKcalOn(history, activeSession, now, profile.weightKg);
  const spent = dayPart + trainingKcal;
  const nutrition = totalOf(meals[today] ?? []);
  const target = dailyTarget(profile, spent);
  const warning = weekWarning({ profile, meals, activity, history, checks, today });
  const waterGoal = waterGoalMl(profile);
  /** El registro llega hasta la meta: lo que tome de más no cuenta. */
  const drunk = Math.min(waterMl, waterGoal);
  const waterPercent = Math.round((drunk / waterGoal) * 100);

  return (
    <div className="screen home">
      <Heading title="Salud">
        Lo que gastas y lo que comes hoy, tu meta según tu objetivo y tu agua. Son estimaciones con valores del USDA, no consejo médico ni nutricional.
      </Heading>
      {warning && <p className="banner">{warning}</p>}

      <section className="exercise-section">
        <h2 className="section-title">Tu día</h2>
        <div className="stats health-stats">
          <Stat icon="meal" value={whole(nutrition.kcal)} label="kcal consumidas" />
          <Stat icon="flame" value={whole(spent)} label="kcal gastadas" />
        </div>
        <button type="button" className="row-card" onClick={() => setChoosing(true)}>
          <span className="row-main row-stack">
            <span className="item-text">Hoy fue: {ACTIVITY_LABELS[level].label}</span>
            <span className="muted small row-detail">
              Gastadas: {whole(dayPart)} en el día + {whole(trainingKcal)} entrenando. Toca para cambiar cómo fue tu día.
            </span>
          </span>
          <Icon name="chevron" />
        </button>
      </section>

      <section className="exercise-section">
        <h2 className="section-title">Tu meta de hoy</h2>
        <div className="card health-water">
          <GoalBar label="Calorías" done={nutrition.kcal} goal={target.kcal} unit="kcal" />
          <GoalBar label="Proteína" done={nutrition.protein} goal={target.protein} unit="g" />
          <p className="item-text">{remainingText(profile, nutrition.kcal, nutrition.protein, target)}</p>
          <p className="muted small">
            Tu meta para {GOAL_LABELS[profile.goal].toLowerCase()}: {describeTarget(profile.goal)}.
          </p>
        </div>
      </section>

      <section className="exercise-section">
        <h2 className="section-title">Agua</h2>
        <div className="card health-water">
          <div className="health-water-head">
            <span className="item-text with-icon">
              <Icon name="drop" />
              Tu meta de agua
            </span>
            <span className="muted small">
              {(drunk / 1000).toLocaleString('es-CL')} de {(waterGoal / 1000).toLocaleString('es-CL')} litros
            </span>
          </div>
          <div className="progress water-progress" aria-label={`Agua ${waterPercent}% de la meta`}>
            <span className="progress-track">
              <i style={{ width: `${waterPercent}%` }} />
            </span>
            <span className="item-text">{waterPercent}%</span>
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

      {choosing && (
        <Sheet
          title="¿Cómo fue tu día?"
          subtitle={`Con esto calculo lo que gastaste hoy, sin contar el entrenamiento. Si no eliges, uso tu día más común (${ACTIVITY_LABELS[profile.usualActivity].label.toLowerCase()}), que cambias en Perfil › Tus datos.`}
          onClose={() => setChoosing(false)}
        >
          <div className="menu-list">
            {ACTIVITY_LEVELS.map((option) => (
              <button
                key={option}
                type="button"
                className={option === level ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={option === level}
                onClick={() => {
                  onActivityChange(today, option);
                  setChoosing(false);
                }}
              >
                <strong>{ACTIVITY_LABELS[option].label}</strong>
                <span className="muted small">{ACTIVITY_LABELS[option].detail}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
