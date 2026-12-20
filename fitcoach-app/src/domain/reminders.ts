import { PLACE_LABELS } from '@fitcore/shared/plan';
import { todayInChile } from '@fitcore/shared/membership';
import { isSameDay } from '@fitcore/training/domain/history';
import type { Session, TrainingSetup } from '@fitcore/training/domain/types';
import { routinesPlannedOn } from '@fitcore/training/domain/schedule';
import { nextCheckAt, type BodyCheck } from './bodyChecks';
import { GLASS_ML, waterGoalMl } from './health';
import type { Profile, WaterLog } from './types';

/** Qué recordatorios quiere el usuario; se eligen en Perfil. */
export interface ReminderSettings {
  training: boolean;
  water: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = { training: true, water: true };

/** Hora del aviso «Hoy es tu sesión» los días con rutina. */
export const TRAINING_HOUR = 8;
/** Los avisos de agua se reparten entre estas horas: uno por cada vaso que falta para la meta. */
export const WATER_START_HOUR = 9;
export const WATER_END_HOUR = 21;
/** Entre dos avisos de agua pasan al menos estos minutos (Android no muestra seguidos los de una misma app). */
const MIN_WATER_GAP_MINUTES = 15;
/** Los avisos de hoy parten este rato después de abrir la app, no en el mismo momento. */
const WATER_DELAY_MINUTES = 30;
const ROUNDING_MINUTES = 5;
const MS_PER_MINUTE = 60_000;

/** Los avisos se programan para esta cantidad de días y se vuelven a programar cada vez que se abre la app. */
const DAYS_AHEAD = 7;
const DAY_MS = 86_400_000;
/** Hora del aviso del control de peso y medidas; va con los de entrenamiento. */
const CHECK_HOUR = 9;
/** Fuera del rango de los avisos diarios (día × 100 + casilla). */
const CHECK_REMINDER_ID = 99_999;
/** Id de cada aviso: día (0 = hoy) × 100 + casilla (0 = entrenamiento, 1… = agua), único y estable. */
const ID_DAY_STEP = 100;

/** Pestaña que abre el aviso al tocarlo: la sesión en Inicio y el agua en Estadísticas. */
export type ReminderTarget = 'home' | 'stats';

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
  water: WaterLog;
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
 * Momentos de `count` avisos repartidos parejo entre `from` y `to` (el primero en `from`, el último en `to`),
 * redondeados a 5 minutos. Si no caben con el espacio mínimo entre avisos, se programan los que caben.
 */
function spread(count: number, from: number, to: number): Date[] {
  const spanMinutes = (to - from) / MS_PER_MINUTE;
  if (count === 0 || spanMinutes < 0) return [];
  const fitting = Math.min(count, Math.floor(spanMinutes / MIN_WATER_GAP_MINUTES) + 1);
  const step = fitting > 1 ? spanMinutes / (fitting - 1) : 0;
  return Array.from({ length: fitting }, (_, index) => {
    const minutes = Math.round((index * step) / ROUNDING_MINUTES) * ROUNDING_MINUTES;
    return new Date(from + minutes * MS_PER_MINUTE);
  });
}

function roundUpToMinutes(timestamp: number, minutes: number): number {
  const step = minutes * MS_PER_MINUTE;
  return Math.ceil(timestamp / step) * step;
}

/**
 * Avisos de los próximos días: la sesión del día (si no entrenó ya) y un aviso de agua por cada vaso que falta
 * para la meta, repartidos entre las 9:00 y las 21:00 (hoy, desde ahora). Solo los que todavía no pasan.
 */
export function plannedReminders({ profile, setup, history, water, checks, settings, now }: ReminderInput): Reminder[] {
  const goal = waterGoalMl(profile);
  const start = new Date(now);
  const reminders: Reminder[] = [];

  for (let offset = 0; offset < DAYS_AHEAD; offset += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const at = (hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
    const idBase = offset * ID_DAY_STEP;

    const planned = routinesPlannedOn(setup, day);
    const trained = history.some((session) => isSameDay(day, session.startedAt));
    if (settings.training && planned.length > 0 && !trained) {
      const names = planned.map(({ routine, place }) => `${routine.name} en ${PLACE_LABELS[place].toLowerCase()}`).join(' y ');
      reminders.push({ id: idBase, at: at(TRAINING_HOUR), title: 'Hoy es tu sesión', body: `Te toca ${names}. ¡Vamos!`, opens: 'home' });
    }

    const drunk = Math.min(goal, water[todayInChile(day)] ?? 0);
    if (settings.water) {
      const dayStart = at(WATER_START_HOUR).getTime();
      const from = offset === 0 ? Math.max(dayStart, roundUpToMinutes(now + WATER_DELAY_MINUTES * MS_PER_MINUTE, ROUNDING_MINUTES)) : dayStart;
      const body = offset === 0 ? `Llevas ${litres(drunk)} de ${litres(goal)} litros.` : `Tu meta es ${litres(goal)} litros al día.`;
      spread(glassesLeft(goal, drunk), from, at(WATER_END_HOUR).getTime()).forEach((moment, index) => {
        reminders.push({ id: idBase + index + 1, at: moment, title: WATER_QUESTION, body, opens: 'stats', asksWater: true });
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

/** El aviso del control sale a las 9:00 del día que toca; si ya está atrasado, a las 9:00 siguientes. */
function checkReminderAt(due: number, now: number): Date {
  const day = new Date(Math.max(due, now));
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), CHECK_HOUR);
  return at.getTime() > now ? at : new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, CHECK_HOUR);
}
