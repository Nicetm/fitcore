import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './account';

/** Token de Firebase registrado para la cuenta actual; se quita al cerrar sesión. */
const TOKEN_KEY = 'fitcore.pushToken';
/** Tipo de aviso que envía la función `avisar-plan`. */
const PLAN_NOTICE = 'plan';
/** Canal de Android de los avisos del trainer; debe coincidir con `ANDROID_CHANNEL` de `supabase/functions/_shared/fcm.ts`. */
const TRAINER_CHANNEL = 'avisos-trainer';
/** Importancia alta: el aviso aparece arriba de la pantalla y suena (con la por defecto solo queda en la bandeja). */
const IMPORTANCE_HIGH = 4;

/** En Android el canal debe existir antes de que llegue el primer aviso que lo usa. */
async function createTrainerChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  await PushNotifications.createChannel({
    id: TRAINER_CHANNEL,
    name: 'Avisos de tu trainer',
    description: 'Cambios en tu plan de entrenamiento',
    importance: IMPORTANCE_HIGH,
    vibration: true,
  });
}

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
  if (receive !== 'granted') return;
  await createTrainerChannel();
  await PushNotifications.register();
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
