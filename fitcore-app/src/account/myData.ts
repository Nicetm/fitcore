import type { WeeklySlot } from '@fitcore/shared/companionship';
import { todayInChile } from '@fitcore/shared/membership';
import type { Weekday } from '@fitcore/shared/plan';
import { AccountError, callFunction, supabase } from './account';

export interface MyData {
  name: string;
  rut: string;
  birthDate: string | null;
  email: string | null;
  phone: string | null;
}

/** Membresía contratada más reciente (la que define hasta cuándo puede entrenar). */
export interface MyMembership {
  /** Nombre del plan como se vendió. */
  planName: string;
  lastDay: string;
}

interface MyDataRow {
  rut: string;
  fecha_nacimiento: string | null;
  correo: string | null;
  telefono: string | null;
  perfiles: { nombre: string };
}

/** Datos personales y de contacto del cliente con sesión iniciada. */
export async function loadMyData(clientId: string): Promise<MyData> {
  const { data, error } = await supabase
    .from('clientes')
    // `clientes` apunta dos veces a `perfiles` (el cliente y quién lo creó): se indica cuál.
    .select('rut, fecha_nacimiento, correo, telefono, perfiles!clientes_id_fkey(nombre)')
    .eq('id', clientId)
    .single<MyDataRow>();
  if (error) throw new AccountError('No se pudieron cargar tus datos. Revisa tu conexión.');
  return { name: data.perfiles.nombre, rut: data.rut, birthDate: data.fecha_nacimiento, email: data.correo, phone: data.telefono };
}

export async function loadMyMembership(clientId: string): Promise<MyMembership | undefined> {
  const { data, error } = await supabase
    .from('membresias')
    .select('plan_nombre, vence')
    .eq('cliente_id', clientId)
    .order('vence', { ascending: false })
    .limit(1)
    .maybeSingle<{ plan_nombre: string; vence: string }>();
  if (error) throw new AccountError('No se pudo cargar tu plan. Revisa tu conexión.');
  return data ? { planName: data.plan_nombre, lastDay: data.vence } : undefined;
}

/** Acompañamiento personal vigente o por empezar, con sus horarios semanales en el gimnasio. */
export interface MyCompanionship {
  start: string;
  lastDay: string;
  slots: WeeklySlot[];
}

export async function loadMyCompanionship(clientId: string): Promise<MyCompanionship | undefined> {
  const { data, error } = await supabase
    .from('acompanamientos')
    .select('inicio, termino, bloques_acompanamiento(dia, hora)')
    .eq('cliente_id', clientId)
    .gte('termino', todayInChile())
    .order('inicio')
    .limit(1)
    .maybeSingle<{ inicio: string; termino: string; bloques_acompanamiento: { dia: Weekday; hora: number }[] }>();
  if (error) throw new AccountError('No se pudo cargar tu acompañamiento. Revisa tu conexión.');
  return data
    ? { start: data.inicio, lastDay: data.termino, slots: data.bloques_acompanamiento.map((block) => ({ day: block.dia, hour: block.hora })) }
    : undefined;
}

/**
 * Guarda los datos ya normalizados (nombre sin espacios sobrantes, RUT «12345678-5», correo en minúsculas,
 * teléfono internacional o `null`). El RUT es el usuario de acceso: si cambia, desde ahora se entra con el nuevo.
 */
export async function saveMyData(clientId: string, current: MyData, next: MyData): Promise<void> {
  if (next.rut !== current.rut) await callFunction('cambiar-rut', { clienteId: clientId, rut: next.rut });
  const { error } = await supabase.rpc('actualizar_mis_datos', {
    p_nombre: next.name,
    p_correo: next.email,
    p_telefono: next.phone,
    p_fecha_nacimiento: next.birthDate,
  });
  if (error) throw new AccountError('No se pudieron guardar tus datos. Revisa tu conexión e intenta de nuevo.');
}
