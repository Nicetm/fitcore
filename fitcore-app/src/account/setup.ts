import { getExercise } from '@fitcore/shared/catalog';
import type { Equipment, PlanPlace, PlanRoutine, TrainingSetup, Zone } from '../domain/types';
import { supabase } from './account';

/** Último plan descargado, para entrenar sin conexión. */
const SETUP_CACHE_KEY = 'fitcore.setup';

interface ExerciseRow {
  id: number;
  orden: number;
  ejercicio_id: string;
  series: number;
  reps_min: number;
  reps_max: number;
  descanso_seg: number;
  carga_kg: number | null;
  prescrito_en: string;
}

interface PlanRow {
  lugar: PlanPlace;
  rutinas: { id: number; nombre: string; orden: number; ejercicios_rutina: ExerciseRow[] }[];
}

interface EvaluationRow {
  zonas_cuidar: Zone[];
  equipo_casa: Equipment[];
  dias_semana: number;
}

interface Snapshot {
  owner: string;
  plans: PlanRow[];
  evaluation: EvaluationRow | null;
}

const byOrder = <T extends { orden: number }>(a: T, b: T) => a.orden - b.orden;

function toRoutine(row: PlanRow['rutinas'][number]): PlanRoutine {
  return {
    id: row.id,
    name: row.nombre,
    exercises: [...row.ejercicios_rutina].sort(byOrder).flatMap((item) => {
      const catalog = getExercise(item.ejercicio_id);
      if (!catalog) {
        console.error(`Ejercicio fuera del catálogo en el plan: ${item.ejercicio_id}`);
        return [];
      }
      return [
        {
          id: item.id,
          exercise: { ...catalog, target: { min: item.reps_min, max: item.reps_max }, restSeconds: item.descanso_seg },
          sets: item.series,
          loadKg: item.carga_kg === null ? null : Number(item.carga_kg),
          prescribedAt: Date.parse(item.prescrito_en),
        },
      ];
    }),
  };
}

function toSetup({ plans, evaluation }: Snapshot): TrainingSetup {
  return {
    plans: plans
      .map((plan) => ({ place: plan.lugar, routines: [...plan.rutinas].sort(byOrder).map(toRoutine).filter((routine) => routine.exercises.length > 0) }))
      .filter((plan) => plan.routines.length > 0),
    careZones: evaluation?.zonas_cuidar ?? [],
    homeEquipment: evaluation?.equipo_casa ?? [],
    daysPerWeek: evaluation?.dias_semana ?? null,
  };
}

function readCache(owner: string): Snapshot | undefined {
  try {
    const cached = JSON.parse(localStorage.getItem(SETUP_CACHE_KEY) ?? 'null') as Snapshot | null;
    return cached?.owner === owner ? cached : undefined;
  } catch {
    return undefined;
  }
}

export interface LoadedSetup {
  setup: TrainingSetup;
  /** Se usó la copia guardada porque no hubo conexión. */
  offline: boolean;
}

/** Planes y última evaluación definidos por el trainer; sin conexión, la última copia descargada. */
export async function loadSetup(owner: string): Promise<LoadedSetup | undefined> {
  const [plans, evaluation] = await Promise.all([
    supabase
      .from('planes')
      .select('lugar, rutinas(id, nombre, orden, ejercicios_rutina(id, orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg, prescrito_en))')
      .eq('cliente_id', owner)
      .returns<PlanRow[]>(),
    supabase
      .from('evaluaciones')
      .select('zonas_cuidar, equipo_casa, dias_semana')
      .eq('cliente_id', owner)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<EvaluationRow>(),
  ]);

  if (plans.error || evaluation.error) {
    const cached = readCache(owner);
    return cached && { setup: toSetup(cached), offline: true };
  }

  const snapshot: Snapshot = { owner, plans: plans.data ?? [], evaluation: evaluation.data };
  localStorage.setItem(SETUP_CACHE_KEY, JSON.stringify(snapshot));
  return { setup: toSetup(snapshot), offline: false };
}
