/** Teléfonos para WhatsApp: se guardan en formato internacional (+56912345678), el que usa wa.me. */

const CHILE_CODE = '56';
const CHILE_MOBILE_DIGITS = 9;
const INTERNATIONAL = /^\+[1-9][0-9]{7,14}$/;

/**
 * Acepta «9 1234 5678», «+56 9 1234 5678» o un número de otro país con «+». Sin código de país
 * se asume Chile. Devuelve `undefined` si no es un número válido.
 */
export function normalizePhone(input: string): string | undefined {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return INTERNATIONAL.test(`+${digits}`) ? `+${digits}` : undefined;
  if (digits.length === CHILE_MOBILE_DIGITS) return `+${CHILE_CODE}${digits}`;
  if (digits.length === CHILE_CODE.length + CHILE_MOBILE_DIGITS && digits.startsWith(CHILE_CODE)) return `+${digits}`;
  return undefined;
}

/** «+56912345678» → «+56 9 1234 5678»; otros países se muestran tal cual. */
export function formatPhone(phone: string): string {
  const match = /^\+56(9)(\d{4})(\d{4})$/.exec(phone);
  return match ? `+56 ${match[1]} ${match[2]} ${match[3]}` : phone;
}

/** Enlace que abre WhatsApp con el mensaje escrito. */
export function whatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace('+', '')}?text=${encodeURIComponent(message)}`;
}
