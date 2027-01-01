import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { todayInChile } from '@fitcore/shared/membership';
import type { Reminder, ReminderTarget } from './domain/reminders';

const TARGETS: ReminderTarget[] = ['home', 'stats', 'meals', 'health'];

/**
 * Avisos de agua nativos (`WaterRemindersPlugin`): salen con la app cerrada y sus botones «Sí» y «No» se responden
 * en la notificación sin abrir la app.
 */
interface WaterRemindersPlugin {
  schedule(options: { reminders: { id: number; at: number; day: string; title: string; body: string }[] }): Promise<void>;
  takeAnswers(): Promise<{ answers: WaterAnswer[] }>;
  takeShown(): Promise<{ count: number }>;
  addListener(event: 'waterReminderOpened', listener: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'waterAnswered', listener: () => void): Promise<PluginListenerHandle>;
}

const WaterReminders = registerPlugin<WaterRemindersPlugin>('WaterReminders');

/** Una respuesta dada desde la notificación: cuándo y si se tomó el vaso. */
export interface WaterAnswer {
  at: number;
  drank: boolean;
}

export interface OpenedReminder {
  target: ReminderTarget;
  /** Se tocó un aviso de agua: la app pregunta si se tomó el vaso. */
  asksWater?: boolean;
}

/** Permiso de avisos del sistema: `prompt` es que todavía no se ha preguntado. */
export type NotificationsState = 'granted' | 'denied' | 'prompt';

function toState(display: string): NotificationsState {
  if (display === 'granted' || display === 'denied') return display;
  return 'prompt';
}

/** Estado del permiso de avisos; en el navegador no hay permiso que pedir. */
export async function notificationsState(): Promise<NotificationsState> {
  if (!Capacitor.isNativePlatform()) return 'granted';
  return toState((await LocalNotifications.checkPermissions()).display);
}

/** Muestra el permiso de avisos del sistema y devuelve la respuesta. */
export async function requestNotifications(): Promise<NotificationsState> {
  if (!Capacitor.isNativePlatform()) return 'granted';
  return toState((await LocalNotifications.requestPermissions()).display);
}

/**
 * Pide el permiso de avisos si todavía no se ha preguntado en este teléfono (p. ej. uno nuevo donde la cuenta ya tenía la
 * guía hecha y nunca se llegó a pedir). Devuelve si se preguntó.
 */
export async function askNotificationsIfNeeded(): Promise<boolean> {
  if ((await notificationsState()) !== 'prompt') return false;
  await requestNotifications();
  return true;
}

/**
 * Reemplaza los avisos programados en el teléfono por `reminders` (vacío: los cancela todos). Los de agua van al
 * módulo nativo y los demás a las notificaciones locales. En el navegador no hay notificaciones del sistema.
 */
export async function replaceReminders(reminders: Reminder[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const water = reminders.filter((reminder) => reminder.asksWater);
  const others = reminders.filter((reminder) => !reminder.asksWater);

  await WaterReminders.schedule({
    reminders: water.map(({ id, at, title, body }) => ({ id, at: at.getTime(), day: todayInChile(at), title, body })),
  });

  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
  }
  if (reminders.length === 0) return;

  if ((await notificationsState()) !== 'granted' || others.length === 0) return;

  await LocalNotifications.schedule({
    notifications: others.map(({ id, at, title, body, opens }) => ({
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

/** Respuestas «Sí» / «No» que se dieron en la notificación con la app cerrada; se entregan una sola vez. */
export async function takeWaterAnswers(): Promise<WaterAnswer[]> {
  if (!Capacitor.isNativePlatform()) return [];
  return (await WaterReminders.takeAnswers()).answers;
}

/** Avisa cada vez que se responde un aviso de agua desde la notificación con la app abierta. Devuelve cómo dejar de escuchar. */
export function onWaterAnswered(listener: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const handle = WaterReminders.addListener('waterAnswered', listener);
  return () => void handle.then((registered) => registered.remove());
}

/** Avisos de agua que quedaban sin responder en la barra: se quitan para que la app pregunte por cada uno. */
export async function takeShownWaterReminders(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  return (await WaterReminders.takeShown()).count;
}

/** Descarta las respuestas y avisos de agua pendientes (al salir de la cuenta): no deben contar para la siguiente. */
export async function discardWaterAnswers(): Promise<void> {
  await takeWaterAnswers();
  await takeShownWaterReminders();
}

/**
 * Al tocar un aviso se abre la app en la pestaña que corresponde (el de agua, con la pregunta). Android guarda el
 * toque hasta que la app lo escucha, así que también funciona cuando el aviso abre la app cerrada. Devuelve la
 * función que deja de escuchar.
 */
export function onReminderOpened(open: (opened: OpenedReminder) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const local = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const target = (notification.extra as { opens?: ReminderTarget } | undefined)?.opens;
    if (target && TARGETS.includes(target)) open({ target });
  });
  const water = WaterReminders.addListener('waterReminderOpened', () => open({ target: 'health', asksWater: true }));
  return () => {
    void local.then((handle) => handle.remove());
    void water.then((handle) => handle.remove());
  };
}
