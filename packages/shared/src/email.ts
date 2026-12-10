/**
 * Correo del cliente: es por donde recupera su clave. La regla que manda está en la base de datos
 * (restricción `clientes_correo_formato`); aquí se adelanta en la web y en las Edge Functions.
 */
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Correo en minúsculas y sin espacios, o `null` si no tiene formato de correo. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

/** «pa•••@gmail.com»: muestra a dónde se envió un código sin exponer el correo completo. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}•••@${domain}`;
}
