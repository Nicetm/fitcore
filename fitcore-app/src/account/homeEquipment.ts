import type { Equipment } from '@fitcore/training/domain/types';
import { AccountError, supabase } from './account';

/** Guarda el equipo que el alumno tiene en casa; su trainer lo ve al armarle el plan de casa. */
export async function saveHomeEquipment(equipment: Equipment[]): Promise<void> {
  const { error } = await supabase.rpc('guardar_mi_equipo_casa', { p_equipo: equipment });
  if (error) throw new AccountError(error.code === '22023' ? error.message : 'No se pudo guardar tu equipo. Revisa tu conexión.');
}
