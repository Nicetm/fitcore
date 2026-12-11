/**
 * Cliente mínimo de la API REST de Flow (https://developers.flow.cl/api): crear un pago y consultar su estado.
 * Cada llamada va firmada: parámetros ordenados por nombre, concatenados «nombrevalor» y firmados con
 * HMAC-SHA256 usando la secretKey; la firma va en el parámetro `s`.
 */
import { HttpError } from './http.ts';

export interface FlowConfig {
  apiUrl: string;
  apiKey: string;
  secretKey: string;
  /** URL pública de las Edge Functions, a la que Flow avisa y redirige. */
  functionsUrl: string;
  /** URL pública de la web, donde el cliente ve el resultado y vuelve a la app. */
  webUrl: string;
}

/** Configuración desde el entorno, o `undefined` si el pago en línea no está habilitado. */
export function flowConfig(): FlowConfig | undefined {
  const apiUrl = Deno.env.get('FLOW_API_URL');
  const apiKey = Deno.env.get('FLOW_API_KEY');
  const secretKey = Deno.env.get('FLOW_SECRET_KEY');
  const functionsUrl = Deno.env.get('FUNCTIONS_PUBLIC_URL');
  const webUrl = Deno.env.get('WEB_PUBLIC_URL');
  if (!apiUrl || !apiKey || !secretKey || !functionsUrl || !webUrl) return undefined;
  return { apiUrl, apiKey, secretKey, functionsUrl, webUrl };
}

type Params = Record<string, string>;

async function sign(params: Params, secretKey: string): Promise<string> {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => key + params[key])
    .join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secretKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(toSign));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function signed(config: FlowConfig, params: Params): Promise<URLSearchParams> {
  const all = { ...params, apiKey: config.apiKey };
  return new URLSearchParams({ ...all, s: await sign(all, config.secretKey) });
}

async function parse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!response.ok || body === null) {
    console.error('Flow respondió', response.status, body);
    throw new HttpError(502, 'El servicio de pago no respondió. Intenta de nuevo en unos minutos.');
  }
  return body;
}

/**
 * Flow cierra la orden si no se paga en este plazo. Los horarios de acompañamiento quedan reservados el
 * doble (ver `duracion_reserva` en la base de datos) para que alcance a llegar la confirmación.
 */
const ORDER_TIMEOUT_SECONDS = 3600;

export interface CreatedPayment {
  /** Página de pago de Flow a la que se envía al cliente. */
  redirectUrl: string;
  token: string;
  flowOrder: number;
}

export async function createPayment(
  config: FlowConfig,
  order: { commerceOrder: string; subject: string; amount: number; email: string },
): Promise<CreatedPayment> {
  const notifyUrl = `${config.functionsUrl}/flow-notificacion`;
  const body = await signed(config, {
    commerceOrder: order.commerceOrder,
    subject: order.subject,
    currency: 'CLP',
    amount: String(order.amount),
    email: order.email,
    urlConfirmation: notifyUrl,
    urlReturn: `${notifyUrl}?retorno=1`,
    timeout: String(ORDER_TIMEOUT_SECONDS),
  });
  const created = await parse<{ url: string; token: string; flowOrder: number }>(
    await fetch(`${config.apiUrl}/payment/create`, { method: 'POST', body }),
  );
  return { redirectUrl: `${created.url}?token=${created.token}`, token: created.token, flowOrder: created.flowOrder };
}

export interface PaymentStatus {
  /** 1 pendiente de pago, 2 pagada, 3 rechazada, 4 anulada. */
  status: number;
  amount: number;
}

export async function getPaymentStatus(config: FlowConfig, token: string): Promise<PaymentStatus> {
  const query = await signed(config, { token });
  const status = await parse<{ status: number; amount: number }>(await fetch(`${config.apiUrl}/payment/getStatus?${query}`));
  return { status: status.status, amount: Math.round(Number(status.amount)) };
}
