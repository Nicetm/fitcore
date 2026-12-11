import { PLACE_LABELS, type PlanPlace, type Weekday } from '@fitcore/shared/plan';
import { useEffect, useState } from 'react';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { PlanExerciseRow, PlanRoutineRow } from '../lib/types';
import { Dialog } from './Dialog';

interface SourcePlan {
  cliente_id: string;
  lugar: PlanPlace;
  nombre: string;
  rutinas: { nombre: string; orden: number; dias: Weekday[]; ejercicios_rutina: (PlanExerciseRow & { orden: number })[] }[];
}

interface CopyPlanDialogProps {
  /** Plan que se edita: no aparece como origen (el del otro lugar del mismo cliente, sí). */
  clientId: string;
  place: PlanPlace;
  onCopy: (routines: PlanRoutineRow[]) => void;
  onClose: () => void;
}

/** Planes de los clientes a cargo, como punto de partida para armar uno nuevo. */
async function loadSources(clientId: string, place: PlanPlace): Promise<SourcePlan[]> {
  const [plans, clients] = await Promise.all([
    supabase
      .from('planes')
      .select('cliente_id, lugar, rutinas(nombre, orden, dias, ejercicios_rutina(orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg))')
      .returns<Omit<SourcePlan, 'nombre'>[]>(),
    supabase.from('vista_clientes').select('id, nombre').returns<{ id: string; nombre: string }[]>(),
  ]);
  const failed = plans.error ?? clients.error;
  if (failed) throw failed;
  const names = new Map((clients.data ?? []).map((client) => [client.id, client.nombre]));
  return (plans.data ?? [])
    .filter((plan) => plan.rutinas.length > 0 && !(plan.cliente_id === clientId && plan.lugar === place))
    .map((plan) => ({ ...plan, nombre: names.get(plan.cliente_id) ?? 'Cliente' }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Rutinas copiadas como nuevas: sin identificadores, con sus días, ejercicios y prescripción. */
function toRoutines(plan: SourcePlan): PlanRoutineRow[] {
  return [...plan.rutinas]
    .sort((a, b) => a.orden - b.orden)
    .map((routine) => ({
      nombre: routine.nombre,
      dias: routine.dias,
      ejercicios: [...routine.ejercicios_rutina]
        .sort((a, b) => a.orden - b.orden)
        .map(({ ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg }) => ({
          ejercicio_id,
          series,
          reps_min,
          reps_max,
          descanso_seg,
          carga_kg: carga_kg === null ? null : Number(carga_kg),
        })),
    }));
}

export function CopyPlanDialog({ clientId, place, onCopy, onClose }: CopyPlanDialogProps) {
  const toast = useToast();
  const [sources, setSources] = useState<SourcePlan[]>();
  const [selected, setSelected] = useState('');

  useEffect(() => {
    loadSources(clientId, place).then(setSources, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [clientId, place, toast]);

  const source = sources?.find((plan) => `${plan.cliente_id}:${plan.lugar}` === selected);

  return (
    <Dialog
      title="Copiar de otro plan"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="button" disabled={!source} onClick={() => source && onCopy(toRoutines(source))}>
            Copiar rutinas
          </button>
        </>
      }
    >
      {!sources ? (
        <p className="muted">Cargando planes…</p>
      ) : sources.length === 0 ? (
        <p className="muted">No hay otros planes armados para copiar todavía.</p>
      ) : (
        <>
          <label className="field">
            <span>Plan de origen</span>
            <select value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="" disabled>
                Elige un plan
              </option>
              {sources.map((plan) => (
                <option key={`${plan.cliente_id}:${plan.lugar}`} value={`${plan.cliente_id}:${plan.lugar}`}>
                  {plan.nombre} · {PLACE_LABELS[plan.lugar]} ({plan.rutinas.length} {plan.rutinas.length === 1 ? 'rutina' : 'rutinas'})
                </option>
              ))}
            </select>
          </label>
          {source && (
            <ul className="copy-preview">
              {toRoutines(source).map((routine, index) => (
                <li key={index}>
                  <strong>{routine.nombre}</strong> <span className="muted small">· {routine.ejercicios.length} ejercicios</span>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">
            Las rutinas se agregan al final de este plan con sus días, ejercicios y cargas. Revísalas antes de guardar: las cargas son las de la otra persona.
          </p>
        </>
      )}
    </Dialog>
  );
}
