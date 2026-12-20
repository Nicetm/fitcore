import { nextPrescription, type Prescription } from '@fitcore/training/domain/progression';
import { activeDuration, countSets, sessionVolumeKg } from '@fitcore/training/domain/session';
import type { Session } from '@fitcore/training/domain/types';
import { supabase } from './account';

/** Sesiones ya recibidas por el gimnasio; las demás se reenvían al abrir la app con conexión. */
const SYNCED_KEY = 'fitcore.syncedSessions';

function readSynced(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SYNCED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function markSynced(id: string): void {
  const synced = readSynced();
  synced.add(id);
  localStorage.setItem(SYNCED_KEY, JSON.stringify([...synced]));
}

const toLoad = ({ weightKg, value }: Prescription) => ({ kg: weightKg, valor: value });
const toLoadOrNull = (prescription: Prescription | undefined) => (prescription ? toLoad(prescription) : null);

/**
 * Lo que ve el trainer en la web: resumen y series hechas de cada ejercicio, con lo programado para hoy y
 * lo que la app le propondrá la próxima vez.
 */
function toPayload(session: Session & { finishedAt: number }) {
  const sets = countSets(session);
  return {
    id: session.id,
    rutina: session.name,
    lugar: session.placeId,
    iniciada_en: new Date(session.startedAt).toISOString(),
    terminada_en: new Date(session.finishedAt).toISOString(),
    duracion_seg: Math.round(activeDuration(session, session.finishedAt) / 1000),
    series_hechas: sets.done,
    series_totales: sets.total,
    volumen_kg: sessionVolumeKg(session),
    energia_baja: session.lowEnergy ?? false,
    molestias: session.pains.map(({ zone, severity }) => ({ zona: zone, intensidad: severity })),
    ejercicios: session.exercises.map((item) => ({
      nombre: item.exercise.name,
      medida: item.exercise.measurement,
      series: item.sets.filter((set) => set.done).map((set) => ({ kg: set.weightKg, valor: set.value })),
      esfuerzo: item.feedback ?? null,
      molestia_leve: item.mildPain ?? null,
      reemplazo_de: item.replacedForPain?.name ?? null,
      programado: item.planned ? toLoad(item.planned) : null,
      proxima: toLoadOrNull(nextPrescription(item, item.feedback)),
    })),
  };
}

/**
 * Envía al gimnasio las sesiones terminadas que aún no recibió. Sin conexión no pasa nada:
 * quedan pendientes y se envían la próxima vez. El servidor ignora las repetidas.
 */
export async function syncSessions(history: Session[]): Promise<void> {
  const synced = readSynced();
  for (const session of history) {
    if (session.finishedAt === undefined || synced.has(session.id)) continue;
    const { error } = await supabase.rpc('registrar_sesion', { p_sesion: toPayload({ ...session, finishedAt: session.finishedAt }) });
    if (error) {
      console.error('No se pudo enviar la sesión al gimnasio', error);
      return;
    }
    markSynced(session.id);
  }
}
