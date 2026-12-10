/** Política de claves de los clientes (la misma que exige Supabase Auth: letras y dígitos). */
export const PASSWORD_MIN_LENGTH = 8;

/** Motivo por el que la clave no cumple la política, o `null` si la cumple. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return `Usa al menos ${PASSWORD_MIN_LENGTH} caracteres, con letras y números.`;
  }
  return null;
}
