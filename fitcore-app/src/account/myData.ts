import { AccountError, supabase } from './account';

export interface MyData {
  rut: string;
  birthDate: string | null;
  email: string | null;
  phone: string | null;
}

/** Datos personales y de contacto del cliente con sesión iniciada. */
export async function loadMyData(clientId: string): Promise<MyData> {
  const { data, error } = await supabase
    .from('clientes')
    .select('rut, fecha_nacimiento, correo, telefono')
    .eq('id', clientId)
    .single<{ rut: string; fecha_nacimiento: string | null; correo: string | null; telefono: string | null }>();
  if (error) throw new AccountError('No se pudieron cargar tus datos. Revisa tu conexión.');
  return { rut: data.rut, birthDate: data.fecha_nacimiento, email: data.correo, phone: data.telefono };
}

/** Guarda el correo (ya normalizado) y el teléfono en formato internacional, o `null` para borrarlo. */
export async function saveMyContact(email: string, phone: string | null): Promise<void> {
  const { error } = await supabase.rpc('actualizar_mis_datos', { p_correo: email, p_telefono: phone });
  if (error) throw new AccountError('No se pudieron guardar tus datos. Revisa tu conexión e intenta de nuevo.');
}
