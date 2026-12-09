import { createClient, FunctionsHttpError } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !publishableKey) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.local');

export const supabase = createClient(url, publishableKey);

/** Llama una Edge Function y devuelve su respuesta, o lanza el mensaje de error que esta envía. */
export async function invoke<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error instanceof FunctionsHttpError) {
    const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? 'No se pudo completar la operación.');
  }
  if (error) throw new Error('No hay conexión con el servidor.');
  return data as T;
}

/** Mensaje legible de un error de Supabase (las funciones SQL ya lo escriben en español). */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) return String((error as { message: unknown }).message);
  return 'Ocurrió un error inesperado.';
}
