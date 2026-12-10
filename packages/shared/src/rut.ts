/**
 * RUT chileno. La validación que manda está en la base de datos (`public.normalizar_rut`);
 * este módulo la adelanta en la web y la app y arma el usuario interno de acceso.
 * Sin dependencias: lo importan la web, la app y las Edge Functions (Deno).
 */

const MAX_BODY_DIGITS = 8;

/** Dominio reservado (RFC 2606): el correo interno nunca se usa para enviar mensajes. */
const LOGIN_EMAIL_DOMAIN = 'clientes.fitcore.invalid';

function checkDigit(body: string): string {
  let sum = 0;
  let factor = 2;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const rest = 11 - (sum % 11);
  if (rest === 11) return '0';
  if (rest === 10) return 'K';
  return String(rest);
}

/** RUT normalizado («12345678-5») o `null` si es inválido. Acepta puntos, guion y espacios. */
export function normalizeRut(input: string): string | null {
  const clean = input.replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return null;
  const body = clean.slice(0, -1).replace(/^0+/, '');
  const digit = clean.slice(-1);
  if (!new RegExp(`^\\d{1,${MAX_BODY_DIGITS}}$`).test(body)) return null;
  return checkDigit(body) === digit ? `${body}-${digit}` : null;
}

/** «12.345.678-5» a partir de un RUT normalizado. */
export function formatRut(rut: string): string {
  const [body, digit] = rut.split('-');
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${digit}`;
}

/**
 * Formato mientras se escribe: «123456785» → «12.345.678-5». El último carácter es el dígito
 * verificador; la K solo se acepta ahí. No valida: para eso está `normalizeRut`.
 */
export function formatRutInput(input: string): string {
  const clean = input
    .toUpperCase()
    .replace(/[^0-9K]/g, '')
    .replace(/K(?=.)/g, '')
    .slice(0, MAX_BODY_DIGITS + 1);
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1);
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${clean.slice(-1)}`;
}

/** Usuario interno de Supabase Auth para un RUT normalizado; el cliente nunca lo ve. */
export function rutLoginEmail(rut: string): string {
  return `${rut.toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`;
}
