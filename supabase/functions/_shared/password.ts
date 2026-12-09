/** Clave temporal que el gimnasio entrega al crear o restablecer una cuenta; se cambia al primer ingreso. */

// Sin caracteres que se confunden al dictarla o leerla (0/O, 1/l/I).
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const LENGTH = 10;

function pick(alphabet: string, random: number): string {
  return alphabet[random % alphabet.length];
}

export function temporaryPassword(): string {
  const random = crypto.getRandomValues(new Uint32Array(LENGTH));
  const all = LETTERS + DIGITS;
  // Cumple la política «letras y dígitos»: las 2 primeras posiciones aseguran uno de cada uno.
  const chars = [pick(LETTERS, random[0]), pick(DIGITS, random[1])];
  for (let index = 2; index < LENGTH; index += 1) chars.push(pick(all, random[index]));
  return chars.join('');
}
