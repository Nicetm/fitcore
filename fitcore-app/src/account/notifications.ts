import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './account';

/** Token de Firebase registrado para la cuenta actual; se quita al cerrar sesión. */
const TOKEN_KEY = 'fitcore.pushToken';
/** Tipo de aviso que envía la función `avisar-plan`. */
const PLAN_NOTICE = 'plan';

async function saveToken(token: string): Promise<void> {
  const { error } = await supabase.rpc('registrar_dispositivo', { p_token: token, p_plataforma: Capacitor.getPlatform() });
  if (error) {
    console.error('No se pudo registrar el teléfono para avisos', error);
    return;
  }
  localStorage.setItem(TOKEN_KEY, token);
}

async function requestAndRegister(): Promise<void> {
  let { receive } = await PushNotifications.checkPermissions();
  if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await PushNotifications.requestPermissions());
  if (receive === 'granted') await PushNotifications.register();
}

/**
 * Pide permiso y registra el teléfono para los avisos del trainer. Sin permiso la app funciona igual:
 * el plan se actualiza al abrirla. `onPlanUpdated` corre cuando llega un aviso con la app abierta.
 */
export function enablePush(onPlanUpdated: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const listeners = [
    PushNotifications.addListener('registration', ({ value }) => void saveToken(value)),
    PushNotifications.addListener('registrationError', (error) => console.error('No se pudo activar las notificaciones', error)),
    PushNotifications.addListener('pushNotificationReceived', ({ data }) => {
      if ((data as { tipo?: string } | undefined)?.tipo === PLAN_NOTICE) onPlanUpdated();
    }),
  ];
  requestAndRegister().catch((error: unknown) => console.error('No se pudo activar las notificaciones', error));

  return () => listeners.forEach((listener) => void listener.then((handle) => handle.remove()));
}

/** Al cerrar sesión el teléfono deja de recibir avisos de esa cuenta. */
export async function disablePush(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const { error } = await supabase.rpc('quitar_dispositivo', { p_token: token });
  if (error) console.error('No se pudo quitar el teléfono de los avisos', error);
  localStorage.removeItem(TOKEN_KEY);
}
