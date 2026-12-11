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

const MAX_INTERNATIONAL_DIGITS = 15;
/** Agrupación chilena: «9 1234 5678» (celular) o «2 2345 6789» (fijo de Santiago). */
const CHILE_GROUPS = [1, 4, 4];

/**
 * Formato mientras se escribe: «912345678» → «+56 9 1234 5678». Sin «+» se asume Chile; con «+» y otro
 * código de país se deja como «+» y dígitos. No valida: para eso está `normalizePhone`.
 */
export function formatPhoneInput(input: string): string {
  const hasPlus = input.trimStart().startsWith('+');
  const digits = input.replace(/\D/g, '');
  if (digits === '') return hasPlus ? '+' : '';
  // «5» puede ser el inicio de «56»: se espera el siguiente dígito antes de decidir.
  if (!hasPlus && digits.length < CHILE_CODE.length && CHILE_CODE.startsWith(digits)) return digits;

  const withCountry = hasPlus || digits.startsWith(CHILE_CODE);
  if (withCountry && !digits.startsWith(CHILE_CODE)) return `+${digits.slice(0, MAX_INTERNATIONAL_DIGITS)}`;

  const national = (withCountry ? digits.slice(CHILE_CODE.length) : digits).slice(0, CHILE_MOBILE_DIGITS);
  if (national === '') return `+${CHILE_CODE}`;
  const groups: string[] = [];
  let start = 0;
  for (const size of CHILE_GROUPS) {
    const group = national.slice(start, start + size);
    if (group) groups.push(group);
    start += size;
  }
  return `+${CHILE_CODE} ${groups.join(' ')}`;
}

/** Largo máximo del campo con el formato chileno («+56 9 1234 5678»). */
export const PHONE_INPUT_MAX_LENGTH = 16;

export const INVALID_PHONE_MESSAGE = 'Teléfono inválido. Usa un celular chileno (+56 9 1234 5678) o un número con código de país (+…).';

/** Enlace que abre WhatsApp con el mensaje escrito. */
export function whatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace('+', '')}?text=${encodeURIComponent(message)}`;
}
