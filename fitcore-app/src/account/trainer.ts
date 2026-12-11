import { AccountError, supabase } from './account';

export interface MyTrainer {
  name: string;
  /** WhatsApp en formato internacional; `null` si el gimnasio aún no lo registra. */
  phone: string | null;
}

/** Trainer asignado al cliente, o `undefined` si no tiene uno. */
export async function loadMyTrainer(): Promise<MyTrainer | undefined> {
  const { data, error } = await supabase.rpc('mi_trainer').maybeSingle<{ nombre: string; telefono: string | null }>();
  if (error) throw new AccountError('No se pudo cargar a tu trainer. Revisa tu conexión.');
  return data ? { name: data.nombre, phone: data.telefono } : undefined;
}
