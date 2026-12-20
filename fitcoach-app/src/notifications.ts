import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder, ReminderTarget } from './domain/reminders';

const TARGETS: ReminderTarget[] = ['home', 'stats'];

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

  await LocalNotifications.schedule({
    notifications: reminders.map(({ id, at, title, body, opens }) => ({
      id,
      title,
      body,
      // Un recordatorio no necesita la hora exacta: sin alarma exacta Android no pide el permiso de alarmas.
      schedule: { at, allowWhileIdle: true },
      isExactNotification: false,
      extra: { opens },
    })),
  });
}

/**
 * Al tocar un aviso se abre la pestaña que corresponde. Android guarda el toque hasta que la app lo escucha,
 * así que también funciona cuando el aviso abre la app cerrada. Devuelve la función que deja de escuchar.
 */
export function onReminderOpened(open: (target: ReminderTarget) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const target = (notification.extra as { opens?: ReminderTarget } | undefined)?.opens;
    if (target && TARGETS.includes(target)) open(target);
  });
  return () => void listener.then((handle) => handle.remove());
}
