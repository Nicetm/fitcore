/**
 * Envío de notificaciones con Firebase Cloud Messaging (API HTTP v1).
 * La cuenta de servicio llega en el secreto FIREBASE_SERVICE_ACCOUNT (JSON en una línea).
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Datos que recibe la app al tocar la notificación (solo texto). */
  data: Record<string, string>;
}

export interface SendResult {
  sent: number;
  /** Tokens que FCM ya no reconoce (app desinstalada o token renovado): se deben borrar. */
  invalidTokens: string[];
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TOKEN_LIFETIME_SECONDS = 3600;
/** Canal de importancia alta que crea la app (`fitcore-app/src/account/notifications.ts`). */
const ANDROID_CHANNEL = 'avisos-trainer';

function serviceAccount(): ServiceAccount {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!raw) throw new Error('Falta el secreto FIREBASE_SERVICE_ACCOUNT');
  return JSON.parse(raw) as ServiceAccount;
}

function base64url(input: ArrayBuffer | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

/** Token OAuth de la cuenta de servicio (JWT firmado con RS256). */
async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + TOKEN_LIFETIME_SECONDS }),
  );
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(account.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${base64url(signature)}` }),
  });
  if (!response.ok) throw new Error(`Firebase rechazó la cuenta de servicio (${response.status})`);
  return ((await response.json()) as { access_token: string }).access_token;
}

function isUnregistered(status: number, body: string): boolean {
  return status === 404 || (status === 400 && body.includes('INVALID_ARGUMENT') && body.includes('registration token'));
}

export async function sendPush(tokens: string[], message: PushMessage): Promise<SendResult> {
  if (tokens.length === 0) return { sent: 0, invalidTokens: [] };
  const account = serviceAccount();
  const bearer = await accessToken(account);
  const url = `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;

  const results = await Promise.all(
    tokens.map(async (token) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: message.title, body: message.body },
            data: message.data,
            android: { priority: 'high', notification: { channel_id: ANDROID_CHANNEL } },
            apns: { payload: { aps: { sound: 'default' } } },
          },
        }),
      });
      const body = response.ok ? '' : await response.text();
      if (!response.ok && !isUnregistered(response.status, body)) console.error(`FCM ${response.status}: ${body}`);
      return { token, ok: response.ok, unregistered: !response.ok && isUnregistered(response.status, body) };
    }),
  );

  return { sent: results.filter((result) => result.ok).length, invalidTokens: results.filter((result) => result.unregistered).map((result) => result.token) };
}
