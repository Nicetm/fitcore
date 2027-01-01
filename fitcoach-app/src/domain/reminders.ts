import { PLACE_LABELS } from '@fitcore/shared/plan';
import { todayInChile } from '@fitcore/shared/membership';
import { isSameDay } from '@fitcore/training/domain/history';
import type { MovedDay, Session, TrainingSetup } from '@fitcore/training/domain/types';
import { routinesPlannedOn } from '@fitcore/training/domain/schedule';
import { nextCheckAt, type BodyCheck } from './bodyChecks';
import { GLASS_ML, waterGoalMl } from './health';
import { MEAL_LABELS, type Meal, type MealLog } from './meals';
import type { Profile, WaterLog } from './types';

/** Comidas que tienen aviso: las cuatro principales; las colaciones no. */
export type ReminderMeal = Exclude<Meal, 'colaciones'>;
export const REMINDER_MEALS: ReminderMeal[] = ['desayuno', 'almuerzo', 'once', 'cena'];

/** Qué recordatorios quiere el usuario y a qué hora; se eligen en Ajustes. */
export interface ReminderSettings {
  training: boolean;
  water: boolean;
  /** Preguntar si anotó cada comida. */
  meals: boolean;
  /** Hora a la que entrena los días con rutina, «HH:MM»; el aviso llega unos minutos antes. */
  trainingTime: string;
  /** Hora de cada comida, «HH:MM»; el aviso llega unos minutos antes. */
  mealTimes: Record<ReminderMeal, string>;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  training: true,
  water: true,
  meals: true,
  trainingTime: '08:00',
  mealTimes: { desayuno: '09:30', almuerzo: '14:30', once: '18:00', cena: '22:00' },
};

/** Lo guardado antes de que existieran los horarios y el aviso de comidas: lo que falta toma su valor por omisión. */
export function withReminderDefaults(stored: Partial<ReminderSettings>): ReminderSettings {
  return { ...DEFAULT_REMINDERS, ...stored, mealTimes: { ...DEFAULT_REMINDERS.mealTimes, ...stored.mealTimes } };
}

/** Cuántos minutos antes de la hora elegida llega el aviso del entrenamiento y de cada comida. */
export const REMINDER_LEAD_MINUTES = 10;

/** El momento en que llega el aviso de `day` para la hora «HH:MM» elegida: unos minutos antes. */
function beforeTime(day: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes - REMINDER_LEAD_MINUTES);
}
/** Los avisos de agua se reparten entre estas horas: uno por cada vaso de la meta. */
export const WATER_START_HOUR = 9;
export const WATER_END_HOUR = 21;
const ROUNDING_MINUTES = 5;
const MS_PER_MINUTE = 60_000;

/** Los avisos se programan para esta cantidad de días y se vuelven a programar cada vez que se abre la app. */
const DAYS_AHEAD = 7;
const DAY_MS = 86_400_000;
/** Hora del aviso del control de peso y medidas; va con los de entrenamiento. */
const CHECK_HOUR = 9;
/** Fuera del rango de los avisos diarios (día × 100 + casilla). */
const CHECK_REMINDER_ID = 99_999;
/** Id de cada aviso: día (0 = hoy) × 100 + casilla (0 = entrenamiento, 1… = agua, 90… = comidas), único y estable. */
const ID_DAY_STEP = 100;
const MEAL_ID_OFFSET = 90;

/** Pestaña que abre el aviso al tocarlo: la sesión en Entrenamiento, el control en Estadísticas, las comidas en Comidas y el agua en Salud. */
export type ReminderTarget = 'home' | 'stats' | 'meals' | 'health';

/** Pregunta del aviso de agua y de la hoja que se abre al tocarlo. */
export const WATER_QUESTION = '¿Te tomaste un vaso de agua?';

export interface Reminder {
  id: number;
  at: Date;
  title: string;
  body: string;
  opens: ReminderTarget;
  /** Aviso de agua: trae los botones «Sí» y «No»; «Sí» suma un vaso a la meta del día. */
  asksWater?: boolean;
}

interface ReminderInput {
  profile: Profile;
  setup: TrainingSetup;
  history: Session[];
  /** Días que pasó a otro: el aviso de entrenamiento va al día nuevo. */
  moved: MovedDay[];
  water: WaterLog;
  /** Lo anotado en Comidas: una comida ya anotada hoy no se vuelve a preguntar. */
  meals: MealLog;
  checks: BodyCheck[];
  settings: ReminderSettings;
  now: number;
}

function litres(ml: number): string {
  return (ml / 1000).toLocaleString('es-CL');
}

/** Vasos que faltan para la meta: uno por aviso. */
export function glassesLeft(goalMl: number, drunkMl: number): number {
  return Math.max(0, Math.ceil((goalMl - drunkMl) / GLASS_ML));
}

/**
 * Horario fijo del día: un aviso por vaso de la meta completa, repartidos parejo entre las 9:00 y las 21:00 y
 * redondeados a 5 minutos. No depende de cuándo se abre la app, así que abrirla no corre los avisos.
 */
function waterSlots(day: Date, glasses: number): Date[] {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate(), WATER_START_HOUR).getTime();
  const spanMinutes = (WATER_END_HOUR - WATER_START_HOUR) * 60;
  const step = glasses > 1 ? spanMinutes / (glasses - 1) : 0;
  return Array.from({ length: glasses }, (_, index) => {
    const minutes = Math.round((index * step) / ROUNDING_MINUTES) * ROUNDING_MINUTES;
    return new Date(from + minutes * MS_PER_MINUTE);
  });
}

/**
 * `count` de los horarios que quedan, repartidos parejo y siempre incluyendo el próximo: si va atrasado salen
 * todos los que quedan; si va adelantado, se saltan algunos.
 */
function pickSlots(slots: Date[], count: number): Date[] {
  if (count >= slots.length) return slots;
  if (count <= 0) return [];
  if (count === 1) return [slots[0]];
  return Array.from({ length: count }, (_, index) => slots[Math.round((index * (slots.length - 1)) / (count - 1))]);
}

/**
 * Avisos de los próximos días: la sesión del día (si no entrenó ya) a la hora elegida, un aviso de agua por cada vaso que
 * falta para la meta en los horarios fijos del día que todavía no pasan, y uno por cada comida que aún no anotó.
 */
export function plannedReminders({ profile, setup, history, moved, water, meals, checks, settings, now }: ReminderInput): Reminder[] {
  const goal = waterGoalMl(profile);
  const start = new Date(now);
  const reminders: Reminder[] = [];

  for (let offset = 0; offset < DAYS_AHEAD; offset += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const idBase = offset * ID_DAY_STEP;

    const planned = routinesPlannedOn(setup, day, moved);
    const trained = history.some((session) => isSameDay(day, session.startedAt));
    if (settings.training && planned.length > 0 && !trained) {
      const names = planned.map(({ routine, place }) => `${routine.name} en ${PLACE_LABELS[place].toLowerCase()}`).join(' y ');
      reminders.push({
        id: idBase,
        at: beforeTime(day, settings.trainingTime),
        title: `Entrenas a las ${settings.trainingTime}`,
        body: `Recuerda que tu entrenamiento de hoy comienza a las ${settings.trainingTime}: te toca ${names}. ¡Vamos!`,
        opens: 'home',
      });
    }
    if (settings.meals) {
      const loggedMeals = new Set((meals[todayInChile(day)] ?? []).map((entry) => entry.meal));
      REMINDER_MEALS.filter((meal) => !loggedMeals.has(meal)).forEach((meal) => {
        const name = MEAL_LABELS[meal].toLowerCase();
        reminders.push({
          id: idBase + MEAL_ID_OFFSET + REMINDER_MEALS.indexOf(meal),
          at: beforeTime(day, settings.mealTimes[meal]),
          title: `Tu ${name} es a las ${settings.mealTimes[meal]}`,
          body: `Recuerda anotar tu ${name} en FitCoach para ver cuánto te falta para tu meta de hoy.`,
          opens: 'meals',
        });
      });
    }

    const drunk = Math.min(goal, water[todayInChile(day)] ?? 0);
    if (settings.water) {
      const body = offset === 0 ? `Llevas ${litres(drunk)} de ${litres(goal)} litros.` : `Tu meta es ${litres(goal)} litros al día.`;
      const upcoming = waterSlots(day, glassesLeft(goal, 0)).filter((moment) => moment.getTime() > now);
      pickSlots(upcoming, glassesLeft(goal, drunk)).forEach((moment, index) => {
        reminders.push({ id: idBase + index + 1, at: moment, title: WATER_QUESTION, body, opens: 'health', asksWater: true });
      });
    }
  }

  if (settings.training) {
    const at = checkReminderAt(nextCheckAt(checks, now), now);
    if (at.getTime() < start.getTime() + DAYS_AHEAD * DAY_MS) {
      reminders.push({ id: CHECK_REMINDER_ID, at, title: 'Hora de tu control', body: 'Anota tu peso y tus medidas para ver cuánto has avanzado.', opens: 'stats' });
    }
  }

  return reminders.filter((reminder) => reminder.at.getTime() > now);
}

/** Si el control quedó atrasado, se vuelve a recordar cada tantos días (no a diario, que cansa). */
const CHECK_OVERDUE_REPEAT_DAYS = 7;

/** El aviso del control sale a las 9:00 del día que toca; si ya pasó, a las 9:00 de cada semana siguiente. */
function checkReminderAt(due: number, now: number): Date {
  const day = new Date(due);
  let at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), CHECK_HOUR);
  while (at.getTime() <= now) at = new Date(at.getFullYear(), at.getMonth(), at.getDate() + CHECK_OVERDUE_REPEAT_DAYS, CHECK_HOUR);
  return at;
}
