import { membershipStatus, todayInChile, type MembershipStatus } from '@fitcore/shared/membership';
import { normalizeRut, rutLoginEmail } from '@fitcore/shared/rut';
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import { clearLocalData } from '@fitcore/training/storage/db';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !publishableKey) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.local');

export const supabase = createClient(url, publishableKey);

/** Último estado conocido de la membresía, para decidir sin conexión (en el gimnasio la señal suele fallar). */
const MEMBERSHIP_CACHE_KEY = 'fitcore.membership';
/** Dueño de los datos de entrenamiento guardados en el teléfono. */
const OWNER_KEY = 'fitcore.owner';
const NOTICE_KEY = 'fitcore.membershipNotice';

export interface Account {
  id: string;
  name: string;
  mustChangePassword: boolean;
  lastDay: string | null;
  membership: MembershipStatus;
}

export class AccountError extends Error {}

interface CachedMembership {
  owner: string;
  name: string;
  lastDay: string | null;
}

function readCache(owner: string): CachedMembership | undefined {
  try {
    const cached = JSON.parse(localStorage.getItem(MEMBERSHIP_CACHE_KEY) ?? 'null') as CachedMembership | null;
    return cached?.owner === owner ? cached : undefined;
  } catch {
    return undefined;
  }
}

/** Si entra otra persona en este teléfono, sus datos no se mezclan con los de la anterior. */
async function claimLocalData(owner: string): Promise<void> {
  const previous = localStorage.getItem(OWNER_KEY);
  if (previous && previous !== owner) await clearLocalData();
  localStorage.setItem(OWNER_KEY, owner);
}

export async function signInWithRut(rutInput: string, password: string): Promise<void> {
  const rut = normalizeRut(rutInput);
  if (!rut) throw new AccountError('RUT inválido. Revisa el dígito verificador.');
  const { error } = await supabase.auth.signInWithPassword({ email: rutLoginEmail(rut), password });
  if (!error) return;
  if (error.code === 'invalid_credentials') throw new AccountError('RUT o clave incorrectos.');
  throw new AccountError('No hay conexión. Revisa tu internet e intenta de nuevo.');
}

/** Cuenta del cliente con sesión iniciada, o `null` si no hay sesión. */
export async function loadAccount(): Promise<Account | null> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return null;
  const id = session.user.id;

  const [profile, membership] = await Promise.all([
    supabase
      .from('perfiles')
      .select('rol, nombre, activo, debe_cambiar_clave')
      .eq('id', id)
      .maybeSingle<{ rol: string; nombre: string; activo: boolean; debe_cambiar_clave: boolean }>(),
    supabase.from('membresias').select('vence').eq('cliente_id', id).order('vence', { ascending: false }).limit(1).maybeSingle<{ vence: string }>(),
  ]);

  if (profile.error || membership.error) {
    const cached = readCache(id);
    if (!cached) throw new AccountError('No hay conexión. Conéctate a internet para entrar la primera vez.');
    await claimLocalData(id);
    return { id, name: cached.name, mustChangePassword: false, lastDay: cached.lastDay, membership: membershipStatus(cached.lastDay) };
  }

  if (profile.data?.rol !== 'cliente') {
    await supabase.auth.signOut();
    throw new AccountError('Esta app es para los clientes del gimnasio. El personal usa la web.');
  }
  if (!profile.data.activo) {
    await supabase.auth.signOut();
    throw new AccountError('Tu cuenta está desactivada. Consulta en la recepción del gimnasio.');
  }

  const lastDay = membership.data?.vence ?? null;
  localStorage.setItem(MEMBERSHIP_CACHE_KEY, JSON.stringify({ owner: id, name: profile.data.nombre, lastDay } satisfies CachedMembership));
  await claimLocalData(id);
  return { id, name: profile.data.nombre, mustChangePassword: profile.data.debe_cambiar_clave, lastDay, membership: membershipStatus(lastDay) };
}

export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new AccountError(error.code === 'weak_password' ? 'La clave es muy débil. Usa letras y números.' : 'No se pudo guardar la clave. Intenta de nuevo.');
  const { error: flagError } = await supabase.rpc('marcar_clave_cambiada');
  if (flagError) throw new AccountError('No se pudo guardar la clave. Intenta de nuevo.');
}

/** Llama a una Edge Function; los errores traen el mensaje en español que envía la función. */
export async function callFunction<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error instanceof FunctionsHttpError) {
    const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
    throw new AccountError(payload?.error ?? 'No se pudo completar. Intenta de nuevo.');
  }
  if (error) throw new AccountError('No hay conexión. Revisa tu internet e intenta de nuevo.');
  return data as T;
}

/** Envía un código al correo registrado del cliente; devuelve el correo enmascarado. */
export async function requestRecoveryCode(rutInput: string): Promise<string> {
  const rut = normalizeRut(rutInput);
  if (!rut) throw new AccountError('RUT inválido. Revisa el dígito verificador.');
  const { destino } = await callFunction<{ destino: string }>('recuperar-clave', { accion: 'solicitar', rut });
  return destino;
}

/** Cambia la clave con el código recibido y deja la sesión iniciada con la clave nueva. */
export async function resetPasswordWithCode(rutInput: string, code: string, password: string): Promise<void> {
  const rut = normalizeRut(rutInput);
  if (!rut) throw new AccountError('RUT inválido. Revisa el dígito verificador.');
  await callFunction('recuperar-clave', { accion: 'confirmar', rut, codigo: code, clave: password });
  await signInWithRut(rut, password);
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

/** El aviso de vencimiento se muestra una vez al día durante la última semana. */
export function shouldShowRenewalNotice(account: Account): boolean {
  return account.membership.kind === 'por-vencer' && localStorage.getItem(NOTICE_KEY) !== todayInChile();
}

export function dismissRenewalNotice(): void {
  localStorage.setItem(NOTICE_KEY, todayInChile());
}
