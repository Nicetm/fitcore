import type { Session } from '@fitcore/training/domain/types';
import { sortChecks, type BodyCheck } from './bodyChecks';
import { trainingKcalOn } from './calories';
import { restingKcal } from './health';
import { shiftDay, totalOf, type MealLog } from './meals';
import type { ActivityLevel, ActivityLog, Goal, Profile } from './types';

export const ACTIVITY_LEVELS: ActivityLevel[] = ['sentado', 'algo', 'activo'];

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; detail: string }> = {
  sentado: { label: 'Sentado', detail: 'Casi todo el día sentado: oficina o trabajo en casa.' },
  algo: { label: 'Caminé algo', detail: 'Caminaste varias cuadras o estuviste un rato de pie.' },
  activo: { label: 'Activo', detail: 'Mucho rato de pie o moviéndote: quehaceres o trabajo físico.' },
};

/**
 * Cuánto se multiplica el gasto en reposo según el día: los factores de actividad habituales con Mifflin-St Jeor
 * (sedentario, actividad ligera y moderada). El entrenamiento no va aquí: se suma aparte, con lo que dura cada sesión.
 */
const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sentado: 1.2, algo: 1.375, activo: 1.55 };

/** Calorías que se suman o se restan al gasto del día según el objetivo; los demás comen lo que gastan. */
const GOAL_KCAL_OFFSET: Partial<Record<Goal, number>> = { ganar_musculo: 300, bajar_grasa: -400 };

/** Proteína diaria por kilo para quien entrena con pesas (Sociedad Internacional de Nutrición Deportiva: 1,4 a 2 g). */
const PROTEIN_G_PER_KG = 1.6;

/** Con menos días anotados en la semana, el promedio no dice nada. */
const MIN_LOGGED_DAYS = 4;
const WEEK_DAYS = 7;

/** Cómo fue el día: lo elegido ese día o, si no se eligió, el día más común. */
export function activityOn(profile: Profile, log: ActivityLog, day: string): ActivityLevel {
  return log[day] ?? profile.usualActivity;
}

/** Lo que gasta el cuerpo en el día sin contar el entrenamiento: el reposo por cuánto se movió. */
export function dayKcal(profile: Profile, day: string, activity: ActivityLevel): number {
  return Math.round(restingKcal(profile, day) * ACTIVITY_FACTORS[activity]);
}

/** Gasto total de un día: el del día más lo entrenado ese día (con la sesión en curso, si es hoy). */
export function spentOn(profile: Profile, log: ActivityLog, day: string, history: Session[], activeSession: Session | undefined, now: number): number {
  return dayKcal(profile, day, activityOn(profile, log, day)) + trainingKcalOn(history, activeSession, now, profile.weightKg);
}

export interface DailyTarget {
  kcal: number;
  protein: number;
}

/** Meta del día según el objetivo: el gasto con lo que suma o resta el objetivo, y la proteína por kilo. */
export function dailyTarget(profile: Profile, spentKcal: number): DailyTarget {
  return { kcal: spentKcal + (GOAL_KCAL_OFFSET[profile.goal] ?? 0), protein: Math.round(profile.weightKg * PROTEIN_G_PER_KG) };
}

/** Cómo se arma la meta, para explicarla: «lo que gastas + 300 kcal». */
export function describeTarget(goal: Goal): string {
  const offset = GOAL_KCAL_OFFSET[goal] ?? 0;
  const kcal = offset === 0 ? 'lo que gastas' : `lo que gastas ${offset > 0 ? '+' : '−'} ${Math.abs(offset)} kcal`;
  return `${kcal} y ${PROTEIN_G_PER_KG.toLocaleString('es-CL')} g de proteína por kilo`;
}

interface WeekInput {
  profile: Profile;
  meals: MealLog;
  activity: ActivityLog;
  history: Session[];
  checks: BodyCheck[];
  /** «AAAA-MM-DD» de hoy en Chile: la semana son los 7 días anteriores, que ya terminaron. */
  today: string;
}

/**
 * Aviso de la semana cuando lo comido va en contra del objetivo: ganar músculo comiendo menos de lo que se gasta (o
 * bajando de peso entre los dos últimos controles), o bajar grasa comiendo más. Sin aviso, `undefined`.
 */
export function weekWarning({ profile, meals, activity, history, checks, today }: WeekInput): string | undefined {
  const gaining = profile.goal === 'ganar_musculo';
  if (!gaining && profile.goal !== 'bajar_grasa') return undefined;
  const logged = Array.from({ length: WEEK_DAYS }, (_, index) => shiftDay(today, -(index + 1))).filter((day) => (meals[day] ?? []).length > 0);
  const average = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) / values.length);
  const gap =
    logged.length >= MIN_LOGGED_DAYS
      ? average(logged.map((day) => totalOf(meals[day]).kcal)) -
        average(logged.map((day) => spentOn(profile, activity, day, history, undefined, Date.parse(`${day}T12:00:00`))))
      : 0;
  const [previous, last] = sortChecks(checks).slice(-2);
  const lostWeight = previous !== undefined && last !== undefined && last.weightKg < previous.weightKg;
  const cardio = profile.training === 'pesas' ? '' : ' Prueba acortar el cardio mientras no subas de peso.';
  if (gaining && gap < 0) {
    return `Esta semana comiste en promedio ${Math.abs(gap).toLocaleString('es-CL')} kcal menos de lo que gastas: así es difícil ganar músculo.${cardio}`;
  }
  if (gaining && lostWeight) return `Bajaste de peso desde tu control anterior: para ganar músculo necesitas comer más de lo que gastas.${cardio}`;
  if (!gaining && gap > 0) return `Esta semana comiste en promedio ${gap.toLocaleString('es-CL')} kcal más de lo que gastas: así es difícil bajar grasa.`;
  return undefined;
}
