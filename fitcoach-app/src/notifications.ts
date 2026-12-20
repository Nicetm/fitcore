import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from './domain/reminders';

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
    notifications: reminders.map(({ id, at, title, body }) => ({
      id,
      title,
      body,
      // Un recordatorio no necesita la hora exacta: sin alarma exacta Android no pide el permiso de alarmas.
      schedule: { at, allowWhileIdle: true },
      isExactNotification: false,
    })),
  });
}
