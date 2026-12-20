import { getExercise } from '@fitcore/shared/catalog';
import { comparePlans, describeChange, type ComparableRoutine } from '@fitcore/shared/planChanges';
import { planFor } from '@fitcore/training/domain/routine';
import type { Equipment, PlanPlace, PlanRoutine, TrainingSetup, Weekday, Zone } from '@fitcore/training/domain/types';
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
  rutinas: { id: number; nombre: string; orden: number; dias?: Weekday[]; ejercicios_rutina: ExerciseRow[] }[];
}

interface EvaluationRow {
  zonas_cuidar: Zone[];
  dias_semana: number;
}

interface Snapshot {
  owner: string;
  plans: PlanRow[];
  /** Lo marca el alumno en Perfil. */
  homeEquipment?: Equipment[];
  evaluation: EvaluationRow | null;
}

const byOrder = <T extends { orden: number }>(a: T, b: T) => a.orden - b.orden;

function toRoutine(row: PlanRow['rutinas'][number]): PlanRoutine {
  return {
    id: row.id,
    name: row.nombre,
    days: row.dias ?? [],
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

function toSetup({ plans, homeEquipment, evaluation }: Snapshot): TrainingSetup {
  return {
    plans: plans
      .map((plan) => ({ place: plan.lugar, routines: [...plan.rutinas].sort(byOrder).map(toRoutine).filter((routine) => routine.exercises.length > 0) }))
      .filter((plan) => plan.routines.length > 0),
    careZones: evaluation?.zonas_cuidar ?? [],
    // Copias guardadas antes de que el alumno marcara su equipo no lo traen.
    homeEquipment: homeEquipment ?? [],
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

/** Cambios que hizo el trainer en el plan de un lugar desde la última descarga. */
export interface PlanNews {
  place: PlanPlace;
  changes: string[];
}

export interface LoadedSetup {
  setup: TrainingSetup;
  /** Se usó la copia guardada porque no hubo conexión. */
  offline: boolean;
  news: PlanNews[];
}

function comparable(setup: TrainingSetup, place: PlanPlace): ComparableRoutine[] {
  return (planFor(setup, place)?.routines ?? []).map((routine) => ({
    name: routine.name,
    days: routine.days,
    exercises: routine.exercises.map((item) => ({
      exerciseId: item.exercise.id,
      sets: item.sets,
      repsMin: item.exercise.target.min,
      repsMax: item.exercise.target.max,
      restSeconds: item.exercise.restSeconds,
      loadKg: item.loadKg,
    })),
  }));
}

function newsBetween(before: TrainingSetup, after: TrainingSetup): PlanNews[] {
  const places = new Set([...before.plans, ...after.plans].map((plan) => plan.place));
  return [...places]
    .map((place) => ({ place, changes: comparePlans(comparable(before, place), comparable(after, place)).map(describeChange) }))
    .filter((news) => news.changes.length > 0);
}

/**
 * Planes y última evaluación definidos por el trainer, y el equipo en casa que marcó el alumno; sin conexión,
 * la última copia descargada.
 * Las novedades se calculan contra esa copia, así se muestran una sola vez aunque la app estuviera cerrada.
 */
export async function loadSetup(owner: string): Promise<LoadedSetup | undefined> {
  const [plans, client, evaluation] = await Promise.all([
    supabase
      .from('planes')
      .select('lugar, rutinas(id, nombre, orden, dias, ejercicios_rutina(id, orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg, prescrito_en))')
      .eq('cliente_id', owner)
      .returns<PlanRow[]>(),
    supabase.from('clientes').select('equipo_casa').eq('id', owner).maybeSingle<{ equipo_casa: Equipment[] }>(),
    supabase
      .from('evaluaciones')
      .select('zonas_cuidar, dias_semana')
      .eq('cliente_id', owner)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<EvaluationRow>(),
  ]);

  const cached = readCache(owner);
  if (plans.error || client.error || evaluation.error) return cached && { setup: toSetup(cached), offline: true, news: [] };

  const snapshot: Snapshot = { owner, plans: plans.data ?? [], homeEquipment: client.data?.equipo_casa ?? [], evaluation: evaluation.data };
  localStorage.setItem(SETUP_CACHE_KEY, JSON.stringify(snapshot));
  const setup = toSetup(snapshot);
  return { setup, offline: false, news: cached ? newsBetween(toSetup(cached), setup) : [] };
}
