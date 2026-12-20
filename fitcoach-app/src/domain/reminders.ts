import { PLACE_LABELS } from '@fitcore/shared/plan';
import { todayInChile } from '@fitcore/shared/membership';
import { isSameDay } from '@fitcore/training/domain/history';
import type { Session, TrainingSetup } from '@fitcore/training/domain/types';
import { routinesPlannedOn } from '@fitcore/training/domain/schedule';
import { waterGoalMl } from './health';
import type { Profile, WaterLog } from './types';

/** Qué recordatorios quiere el usuario; se eligen en Perfil. */
export interface ReminderSettings {
  training: boolean;
  water: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = { training: true, water: true };

/** Hora del aviso «Hoy es tu sesión» los días con rutina. */
export const TRAINING_HOUR = 8;
/** Horas de los avisos de agua, cada 2 horas durante el día. */
export const WATER_HOURS = [10, 12, 14, 16, 18, 20];

/** Los avisos se programan para esta cantidad de días y se vuelven a programar cada vez que se abre la app. */
const DAYS_AHEAD = 7;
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
  settings: ReminderSettings;
  now: number;
}

function litres(ml: number): string {
  return (ml / 1000).toLocaleString('es-CL');
}

/**
 * Avisos de los próximos días: la sesión del día (si no entrenó ya) y tomar agua cada 2 horas mientras no
 * cumpla la meta. Solo los que todavía no pasan.
 */
export function plannedReminders({ profile, setup, history, water, settings, now }: ReminderInput): Reminder[] {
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

    const drunk = water[todayInChile(day)] ?? 0;
    if (settings.water && drunk < goal) {
      WATER_HOURS.forEach((hour, index) => {
        const body = offset === 0 ? `Llevas ${litres(drunk)} de ${litres(goal)} litros.` : `Tu meta es ${litres(goal)} litros al día.`;
        reminders.push({ id: idBase + index + 1, at: at(hour), title: WATER_QUESTION, body, opens: 'stats', asksWater: true });
      });
    }
  }

  return reminders.filter((reminder) => reminder.at.getTime() > now);
}
