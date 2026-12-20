import type { Zone } from '@fitcore/training/domain/types';
import { AccountError, supabase } from './account';

/** Zonas a cuidar que el cliente ya avisó que no le molestan y que el trainer aún no revisa. */
export async function loadPendingZoneNotices(owner: string): Promise<Zone[]> {
  const { data, error } = await supabase.from('avisos_zona').select('zona').eq('cliente_id', owner).eq('estado', 'pendiente').returns<{ zona: Zone }[]>();
  if (error) throw new AccountError('No se pudieron cargar tus avisos.');
  return data.map(({ zona }) => zona);
}

/** Avisa al trainer que la zona ya no molesta; él la quita de la evaluación desde la web. */
export async function notifyZoneRelief(zone: Zone): Promise<void> {
  const { error } = await supabase.rpc('avisar_zona_sin_molestia', { p_zona: zone });
  if (error) throw new AccountError(error.code === '22023' ? error.message : 'No se pudo enviar el aviso. Revisa tu conexión.');
}
