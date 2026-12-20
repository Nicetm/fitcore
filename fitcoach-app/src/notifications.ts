import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder, ReminderTarget } from './domain/reminders';

const TARGETS: ReminderTarget[] = ['home', 'stats'];

/** Botones del aviso de agua. */
const WATER_ACTION_TYPE = 'water';
const DRANK_ACTION = 'drank';
const NOT_YET_ACTION = 'not-yet';

/** Lo que respondió en el aviso de agua: con un botón, «Sí» o «No»; tocando el aviso, todavía nada. */
export type WaterAnswer = 'drank' | 'not-yet' | 'unanswered';

export interface OpenedReminder {
  target: ReminderTarget;
  /** Solo en los avisos de agua. */
  water?: WaterAnswer;
}

/**
 * Reemplaza los avisos programados en el teléfono por `reminders` (vacío: los cancela todos). Salen en la barra
 * de notificaciones aunque la app esté cerrada. En el navegador no hay notificaciones del sistema: no hace nada.
 */
export async function replaceReminders(reminders: Reminder[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
  }
  if (reminders.length === 0) return;

  const { display } = await LocalNotifications.requestPermissions();
  if (display !== 'granted') return;

  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: WATER_ACTION_TYPE,
        actions: [
          { id: DRANK_ACTION, title: 'Sí' },
          { id: NOT_YET_ACTION, title: 'No' },
        ],
      },
    ],
  });
  await LocalNotifications.schedule({
    notifications: reminders.map(({ id, at, title, body, opens, asksWater }) => ({
      id,
      title,
      body,
      // Un recordatorio no necesita la hora exacta: sin alarma exacta Android no pide el permiso de alarmas.
      schedule: { at, allowWhileIdle: true },
      isExactNotification: false,
      actionTypeId: asksWater ? WATER_ACTION_TYPE : undefined,
      extra: { opens, asksWater: asksWater === true },
    })),
  });
}

function waterAnswer(actionId: string): WaterAnswer {
  if (actionId === DRANK_ACTION) return 'drank';
  if (actionId === NOT_YET_ACTION) return 'not-yet';
  return 'unanswered';
}

/**
 * Al tocar un aviso o uno de sus botones se abre la app en la pestaña que corresponde. Android guarda el toque
 * hasta que la app lo escucha, así que también funciona cuando el aviso abre la app cerrada. Devuelve la
 * función que deja de escuchar.
 */
export function onReminderOpened(open: (opened: OpenedReminder) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const extra = notification.extra as { opens?: ReminderTarget; asksWater?: boolean } | undefined;
    if (!extra?.opens || !TARGETS.includes(extra.opens)) return;
    open({ target: extra.opens, water: extra.asksWater ? waterAnswer(actionId) : undefined });
  });
  return () => void listener.then((handle) => handle.remove());
}
