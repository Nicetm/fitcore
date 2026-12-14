import {
  ALL_EQUIPMENT,
  EQUIPMENT_LABELS,
  exercisesForEquipment,
  getExercise,
  ZONE_LABELS,
  type Equipment,
  type Exercise,
  type Zone,
} from '@fitcore/shared/catalog';
import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { PLACE_LABELS, WEEKDAY_LABELS, WEEKDAY_SHORT, WEEKDAYS, type PlanPlace, type Weekday } from '@fitcore/shared/plan';
import { comparePlans, summarizeChanges, type ComparableRoutine } from '@fitcore/shared/planChanges';
import { useEffect, useMemo, useState } from 'react';
import { useBlocker, useParams } from 'react-router';
import { CopyPlanDialog } from '../components/CopyPlanDialog';
import { ConfirmDialog } from '../components/Dialog';
import { ExercisePicker } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { PageHeader } from '../components/PageHeader';
import { StatusMessage } from '../components/StatusMessage';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { PlanExerciseRow, PlanRoutineRow } from '../lib/types';

const PLACES: PlanPlace[] = ['gimnasio', 'casa'];
const DEFAULT_SETS = 3;
const ROUTINE_LETTERS = 'ABCDEFG';

interface StoredRoutine {
  id: number;
  nombre: string;
  orden: number;
  dias: Weekday[];
  ejercicios_rutina: (PlanExerciseRow & { id: number; orden: number })[];
}

interface Context {
  nombre: string;
  zonas: Zone[];
  /** Lo marca el alumno en su app. */
  equipoCasa: Equipment[];
  /** Días por semana que anotó el trainer en la última evaluación; `null` sin evaluación. */
  diasSemana: number | null;
  routines: PlanRoutineRow[];
}

function newExercise(exercise: Exercise): PlanExerciseRow {
  return {
    ejercicio_id: exercise.id,
    series: DEFAULT_SETS,
    reps_min: exercise.target.min,
    reps_max: exercise.target.max,
    descanso_seg: exercise.restSeconds,
    carga_kg: exercise.measurement === 'load' ? exercise.startKg.beginner : null,
  };
}

function comparable(routines: PlanRoutineRow[]): ComparableRoutine[] {
  return routines.map((routine) => ({
    name: routine.nombre,
    days: routine.dias,
    exercises: routine.ejercicios.map((item) => ({
      exerciseId: item.ejercicio_id,
      sets: item.series,
      repsMin: item.reps_min,
      repsMax: item.reps_max,
      restSeconds: item.descanso_seg,
      loadKg: item.carga_kg,
    })),
  }));
}

function deliveryNotice({ enviados, dispositivos }: { enviados: number; dispositivos: number }): string {
  if (dispositivos === 0) return 'Plan guardado. El cliente aún no tiene la app con notificaciones activadas; verá los cambios al abrirla.';
  if (enviados === 0) return 'Plan guardado, pero no se pudo entregar el aviso. El cliente verá los cambios al abrir la app.';
  return `Plan guardado y aviso enviado a ${enviados === 1 ? '1 teléfono' : `${enviados} teléfonos`}.`;
}

function move<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

async function loadContext(clientId: string, place: PlanPlace): Promise<Context> {
  const [profile, equipment, evaluation, plan] = await Promise.all([
    supabase.from('perfiles').select('nombre').eq('id', clientId).single<{ nombre: string }>(),
    supabase.from('clientes').select('equipo_casa').eq('id', clientId).single<{ equipo_casa: Equipment[] }>(),
    supabase
      .from('evaluaciones')
      .select('zonas_cuidar, dias_semana')
      .eq('cliente_id', clientId)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<{ zonas_cuidar: Zone[]; dias_semana: number }>(),
    supabase
      .from('planes')
      .select('rutinas(id, nombre, orden, dias, ejercicios_rutina(id, orden, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg))')
      .eq('cliente_id', clientId)
      .eq('lugar', place)
      .maybeSingle<{ rutinas: StoredRoutine[] }>(),
  ]);
  const failed = [profile, equipment, evaluation, plan].find((result) => result.error);
  if (failed?.error) throw failed.error;

  const routines = [...(plan.data?.rutinas ?? [])]
    .sort((a, b) => a.orden - b.orden)
    .map((routine) => ({
      id: routine.id,
      nombre: routine.nombre,
      dias: routine.dias,
      ejercicios: [...routine.ejercicios_rutina]
        .sort((a, b) => a.orden - b.orden)
        .map(({ id, ejercicio_id, series, reps_min, reps_max, descanso_seg, carga_kg }) => ({
          id,
          ejercicio_id,
          series,
          reps_min,
          reps_max,
          descanso_seg,
          carga_kg: carga_kg === null ? null : Number(carga_kg),
        })),
    }));

  return {
    nombre: profile.data!.nombre,
    zonas: evaluation.data?.zonas_cuidar ?? [],
    equipoCasa: equipment.data!.equipo_casa,
    diasSemana: evaluation.data?.dias_semana ?? null,
    routines,
  };
}

/**
 * El trainer arma el plan de un lugar: rutinas con sus días de la semana, ejercicios y prescripción.
 * Un día puede tener varias rutinas; se hacen en el orden de esta página.
 */
export function PlanEditorPage() {
  const { id = '', lugar } = useParams();
  const place = PLACES.includes(lugar as PlanPlace) ? (lugar as PlanPlace) : 'gimnasio';
  const [context, setContext] = useState<Context>();
  const [routines, setRoutines] = useState<PlanRoutineRow[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Rutina que se pide quitar, a la espera de confirmación. */
  const [removing, setRemoving] = useState<number>();
  const [copying, setCopying] = useState(false);
  /** Plan que el cliente conoce: el de al abrir la página o el del último aviso. El aviso describe lo cambiado desde ahí. */
  const [notifiedRoutines, setNotifiedRoutines] = useState<PlanRoutineRow[]>([]);
  const toast = useToast();

  useEffect(() => {
    loadContext(id, place).then(
      (loaded) => {
        setContext(loaded);
        setRoutines(loaded.routines);
        setNotifiedRoutines(loaded.routines);
      },
      (caught: unknown) => {
        setLoadFailed(true);
        toast.error(errorMessage(caught));
      },
    );
  }, [id, place, toast]);

  /** Hay cambios sin guardar: se avisa antes de salir de la página o cerrar la pestaña. */
  const dirty = context !== undefined && JSON.stringify(routines) !== JSON.stringify(context.routines);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const equipment = place === 'gimnasio' ? ALL_EQUIPMENT : (context?.equipoCasa ?? []);
  /** Días de la semana con al menos una rutina, para compararlos con los de la evaluación. */
  const plannedDays = WEEKDAYS.filter((day) => routines.some((routine) => routine.dias.includes(day)));
  const available = useMemo(() => exercisesForEquipment(equipment), [equipment]);

  const updateRoutine = (index: number, change: Partial<PlanRoutineRow>) =>
    setRoutines((current) => current.map((routine, position) => (position === index ? { ...routine, ...change } : routine)));

  const updateExercise = (routineIndex: number, exerciseIndex: number, change: Partial<PlanExerciseRow>) =>
    updateRoutine(routineIndex, {
      ejercicios: routines[routineIndex].ejercicios.map((item, position) => (position === exerciseIndex ? { ...item, ...change } : item)),
    });

  const addRoutine = () =>
    setRoutines((current) => [...current, { nombre: `Rutina ${ROUTINE_LETTERS[current.length] ?? current.length + 1}`, dias: [], ejercicios: [] }]);

  const toggleDay = (routineIndex: number, day: Weekday) => {
    const days = routines[routineIndex].dias;
    updateRoutine(routineIndex, { dias: days.includes(day) ? days.filter((current) => current !== day) : [...days, day].sort((a, b) => a - b) });
  };

  /** El plan ya quedó guardado: si el aviso falla se informa eso, no un error de guardado. */
  const notifyClient = async (current: PlanRoutineRow[]) => {
    const resumen = summarizeChanges(comparePlans(comparable(notifiedRoutines), comparable(current)));
    try {
      const delivery = await invoke<{ enviados: number; dispositivos: number }>('avisar-plan', { clienteId: id, lugar: place, resumen });
      setNotifiedRoutines(current);
      toast.success(deliveryNotice(delivery));
    } catch (caught) {
      toast.error(`Plan guardado, pero no se pudo avisar al cliente: ${errorMessage(caught)}`);
    }
  };

  /** Guarda el plan y avisa al teléfono del cliente. */
  const save = async () => {
    const problem = routines
      .map((routine) => {
        if (routine.nombre.trim() === '') return 'Cada rutina necesita un nombre.';
        if (routine.dias.length === 0) return `Elige los días de la rutina «${routine.nombre}».`;
        if (routine.ejercicios.length === 0) return `La rutina «${routine.nombre}» no tiene ejercicios.`;
        return undefined;
      })
      .find(Boolean);
    if (problem) {
      toast.error(problem);
      return;
    }
    const badRange = routines.flatMap((routine) => routine.ejercicios).find((item) => item.reps_max < item.reps_min);
    if (badRange) {
      toast.error(`${getExercise(badRange.ejercicio_id)?.name}: el máximo de repeticiones es menor que el mínimo.`);
      return;
    }
    setSaving(true);
    try {
      const { error: saveError } = await supabase.rpc('guardar_plan', { p_cliente: id, p_lugar: place, p_rutinas: routines });
      if (saveError) throw saveError;
      const reloaded = await loadContext(id, place);
      setContext(reloaded);
      setRoutines(reloaded.routines);
      await notifyClient(reloaded.routines);
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  if (loadFailed) return <StatusMessage text="No se pudo cargar el plan." />;
  if (!context) return <StatusMessage text="Cargando…" />;

  return (
    <section>
      <PageHeader
        title={`Plan ${PLACE_LABELS[place].toLowerCase()}`}
        back={{ to: `/clientes/${id}`, label: context.nombre }}
        subtitle={
          <>
            Marca en cada rutina los días que la hace.
          </>
        }
        actions={
          <>
            {/* Sin rutinas, «Copiar de otro plan» está en la tarjeta vacía: no se repite aquí. */}
            {routines.length > 0 && (
              <button type="button" className="button secondary with-icon" onClick={() => setCopying(true)}>
                <Icon name="copy" />
                Copiar de otro plan
              </button>
            )}
            {dirty ? (
              <button type="button" className="button" disabled={saving} onClick={() => void save()}>
                {saving ? 'Guardando…' : 'Guardar plan'}
              </button>
            ) : (
              // Sin cambios no hay nada que guardar: se dice con un estado gris, no con un botón naranjo apagado.
              <span className="saved-state">
                <Icon name="check" />
                Sin cambios por guardar
              </span>
            )}
          </>
        }
      />

      {copying && (
        <CopyPlanDialog
          clientId={id}
          place={place}
          onClose={() => setCopying(false)}
          onCopy={(copied) => {
            setRoutines((current) => [...current, ...copied]);
            setCopying(false);
            toast.success(`Se agregaron ${copied.length} ${copied.length === 1 ? 'rutina' : 'rutinas'}. Revísalas y guarda el plan.`);
          }}
        />
      )}

      {blocker.state === 'blocked' && (
        <ConfirmDialog
          title="Cambios sin guardar"
          message="Si sales ahora se pierden los cambios de este plan."
          confirmLabel="Salir sin guardar"
          danger
          onCancel={() => blocker.reset()}
          onConfirm={() => blocker.proceed()}
        />
      )}

      {place === 'casa' && (
        <article className="card home-equipment">
          <h2>Equipo en casa</h2>
          {context.equipoCasa.length === 0 ? (
            <p>{context.nombre.split(' ')[0]} no ha marcado equipo en su app: solo se ofrecen ejercicios con el peso del cuerpo.</p>
          ) : (
            <>
              <ul className="chips">
                {context.equipoCasa.map((item) => (
                  <li key={item} className="chip is-on">
                    {EQUIPMENT_LABELS[item]}
                  </li>
                ))}
              </ul>
              <p className="small">Lo marcó {context.nombre.split(' ')[0]} en su app. Al agregar ejercicios solo se ofrecen los que se hacen con este equipo.</p>
            </>
          )}
        </article>
      )}

      {context.zonas.length > 0 && (
        <p className="notice">Zonas a cuidar: {context.zonas.map((zone) => ZONE_LABELS[zone]).join(', ')}. Los ejercicios que las exigen se marcan en naranjo.</p>
      )}

      {/* Lo que dijo el cliente en la evaluación y lo que pide este plan deben calzar. */}
      {/* Solo en el gimnasio: el plan casa es un complemento y suele tener menos días. */}
      {place === 'gimnasio' && context.diasSemana !== null && plannedDays.length > 0 && plannedDays.length !== context.diasSemana && (
        <p className="notice notice-warning">
          En la evaluación dijo que entrena {context.diasSemana} {context.diasSemana === 1 ? 'día' : 'días'} por semana, y este plan tiene rutinas{' '}
          {plannedDays.length} {plannedDays.length === 1 ? 'día' : 'días'} ({plannedDays.map((day) => WEEKDAY_LABELS[day]).join(', ')}). Ajusta los días de las
          rutinas o actualiza la evaluación.
        </p>
      )}

      {routines.map((routine, routineIndex) => (
        <article key={routine.id ?? `nueva-${routineIndex}`} className="card routine">
          <div className="routine-header">
            <div className="routine-title">
              <input className="routine-name" value={routine.nombre} onChange={(event) => updateRoutine(routineIndex, { nombre: event.target.value })} aria-label="Nombre de la rutina" />
              <div className="routine-days" role="group" aria-label={`Días de ${routine.nombre}`}>
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={routine.dias.includes(day) ? 'day-chip is-on' : 'day-chip'}
                    aria-pressed={routine.dias.includes(day)}
                    aria-label={WEEKDAY_LABELS[day]}
                    onClick={() => toggleDay(routineIndex, day)}
                  >
                    {WEEKDAY_SHORT[day]}
                  </button>
                ))}
                {routine.dias.length === 0 && <span className="small accent">Sin días: el cliente no la verá</span>}
              </div>
            </div>
            <div className="row-actions">
              <IconButton icon="arrow-up" label="Subir rutina (se hace antes ese día)" disabled={routineIndex === 0} onClick={() => setRoutines(move(routines, routineIndex, routineIndex - 1))} />
              <IconButton
                icon="arrow-down"
                label="Bajar rutina (se hace después ese día)"
                disabled={routineIndex === routines.length - 1}
                onClick={() => setRoutines(move(routines, routineIndex, routineIndex + 1))}
              />
              <IconButton icon="trash" label="Quitar rutina" danger onClick={() => setRemoving(routineIndex)} />
            </div>
          </div>

          {routine.ejercicios.length > 0 && (
            <table className="table plan-table">
              <thead>
                <tr>
                  <th>Ejercicio</th>
                  <th>Series</th>
                  <th>Reps / seg</th>
                  <th>Descanso (s)</th>
                  <th title="Con esta carga parte la app. Después la sube o la baja sola según cómo le fue al cliente en cada serie.">
                    Carga inicial (kg) <span className="muted">ⓘ</span>
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {routine.ejercicios.map((item, exerciseIndex) => {
                  const exercise = getExercise(item.ejercicio_id);
                  const conflict = exercise?.stresses.filter((zone) => context.zonas.includes(zone)) ?? [];
                  const unavailable = exercise !== undefined && !available.includes(exercise);
                  const media = exerciseMediaUrl(item.ejercicio_id);
                  return (
                    <tr key={item.id ?? `nuevo-${exerciseIndex}`}>
                      <td>
                        <div className="exercise-cell">
                          {media ? (
                            <img className="exercise-thumb" src={media} alt={`Cómo se hace ${exercise?.name ?? ''}`} />
                          ) : (
                            <span className="exercise-thumb is-empty" aria-hidden="true" />
                          )}
                          <div>
                            <strong className={conflict.length > 0 ? 'accent' : undefined}>{exercise?.name ?? item.ejercicio_id}</strong>
                            <span className="muted small block">
                              {exercise?.works.join(', ')}
                              {conflict.length > 0 && ` · exige ${conflict.map((zone) => ZONE_LABELS[zone].toLowerCase()).join(', ')}`}
                              {unavailable && ' · no está disponible con el equipo de este lugar'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <NumberCell value={item.series} min={1} max={10} onChange={(series) => updateExercise(routineIndex, exerciseIndex, { series })} label="Series" />
                      </td>
                      <td>
                        <div className="range">
                          <NumberCell value={item.reps_min} min={1} max={600} onChange={(reps_min) => updateExercise(routineIndex, exerciseIndex, { reps_min })} label="Mínimo" />
                          <span className="muted">–</span>
                          <NumberCell value={item.reps_max} min={1} max={600} onChange={(reps_max) => updateExercise(routineIndex, exerciseIndex, { reps_max })} label="Máximo" />
                        </div>
                      </td>
                      <td>
                        <NumberCell value={item.descanso_seg} min={15} max={600} step={15} onChange={(descanso_seg) => updateExercise(routineIndex, exerciseIndex, { descanso_seg })} label="Descanso" />
                      </td>
                      <td>
                        {exercise?.measurement === 'load' ? (
                          <NumberCell
                            value={item.carga_kg ?? 0}
                            min={0}
                            max={500}
                            step={exercise.stepKg || 1}
                            onChange={(carga_kg) => updateExercise(routineIndex, exerciseIndex, { carga_kg })}
                            label="Carga inicial"
                          />
                        ) : (
                          <span className="muted small">Sin peso</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <IconButton
                            icon="arrow-up"
                            label="Subir ejercicio"
                            disabled={exerciseIndex === 0}
                            onClick={() => updateRoutine(routineIndex, { ejercicios: move(routine.ejercicios, exerciseIndex, exerciseIndex - 1) })}
                          />
                          <IconButton
                            icon="arrow-down"
                            label="Bajar ejercicio"
                            disabled={exerciseIndex === routine.ejercicios.length - 1}
                            onClick={() => updateRoutine(routineIndex, { ejercicios: move(routine.ejercicios, exerciseIndex, exerciseIndex + 1) })}
                          />
                          <IconButton
                            icon="close"
                            label="Quitar ejercicio de la rutina"
                            danger
                            onClick={() => updateRoutine(routineIndex, { ejercicios: routine.ejercicios.filter((_, position) => position !== exerciseIndex) })}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <ExercisePicker
            exercises={available}
            careZones={context.zonas}
            onPick={(exercise) => updateRoutine(routineIndex, { ejercicios: [...routine.ejercicios, newExercise(exercise)] })}
          />
        </article>
      ))}

      {routines.length === 0 ? (
        // Sin rutinas el plan queda vacío: se explica en una tarjeta, con las dos formas de empezar.
        <article className="card empty-state">
          <Icon name="list" size={28} />
          <h2>{context.nombre.split(' ')[0]} aún no tiene plan {PLACE_LABELS[place].toLowerCase()}</h2>
          <p className="muted">
            Agrega una rutina por cada tipo de día (por ejemplo Torso, Pierna) y márcale los días en que la hace, o parte copiando el plan de otro alumno.
            {dirty && ' Si guardas así, el plan se elimina.'}
          </p>
          <div className="actions">
            <button type="button" className="button secondary with-icon" onClick={() => setCopying(true)}>
              <Icon name="copy" />
              Copiar de otro plan
            </button>
            <button type="button" className="button with-icon" onClick={addRoutine}>
              <Icon name="plus" />
              Agregar rutina
            </button>
          </div>
        </article>
      ) : (
        <button type="button" className="button secondary with-icon" onClick={addRoutine}>
          <Icon name="plus" />
          Agregar otra rutina
        </button>
      )}

      {removing !== undefined && routines[removing] && (
        <ConfirmDialog
          title="Quitar rutina"
          message={
            <>
              Se quita <strong>{routines[removing].nombre}</strong> con sus {routines[removing].ejercicios.length} ejercicios. El cambio se aplica al guardar el plan.
            </>
          }
          confirmLabel="Quitar rutina"
          danger
          onCancel={() => setRemoving(undefined)}
          onConfirm={() => {
            setRoutines(routines.filter((_, position) => position !== removing));
            setRemoving(undefined);
          }}
        />
      )}
    </section>
  );
}

interface NumberCellProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  label: string;
  onChange: (value: number) => void;
}

function NumberCell({ value, min, max, step = 1, label, onChange }: NumberCellProps) {
  return (
    <input
      className="number"
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      aria-label={label}
      onChange={(event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
      }}
    />
  );
}
