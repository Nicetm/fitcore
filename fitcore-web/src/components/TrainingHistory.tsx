import { ZONE_LABELS } from '@fitcore/shared/catalog';
import { PLACE_LABELS } from '@fitcore/shared/plan';
import { useEffect, useState } from 'react';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Activity, TrainingSession } from '../lib/types';
import { nextSort, PAGE_SIZE, Pagination, TableView, type Column, type Sort } from './DataTable';
import { Dialog } from './Dialog';
import { IconButton } from './IconButton';

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
const hour = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' });

const SESSION_SELECT = 'id, rutina, lugar, iniciada_en, duracion_seg, series_hechas, series_totales, volumen_kg, energia_baja, molestias, ejercicios';

const EFFORT_LABELS: Record<NonNullable<TrainingSession['ejercicios'][number]['esfuerzo']>, string> = {
  'very-easy': 'Muy fácil',
  easy: 'Fácil',
  moderate: 'Justo',
  failure: 'Al fallo',
  missed: 'No llegó',
};

function minutes(seconds: number): string {
  return `${Math.round(seconds / 60)} min`;
}

function daysSince(timestamp: string): number {
  return Math.floor((Date.now() - Date.parse(timestamp)) / 86_400_000);
}

function lastSessionText(activity: Activity | undefined): string {
  if (!activity?.ultima_sesion) return 'Aún no entrena con la app';
  const days = daysSince(activity.ultima_sesion);
  return days === 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`;
}

function describeSet(measure: TrainingSession['ejercicios'][number]['medida'], { kg, valor }: { kg: number; valor: number }): string {
  if (measure === 'time') return `${valor} s`;
  return measure === 'load' ? `${number.format(kg)} kg × ${valor}` : `${valor} reps`;
}

/** Lo que conviene mirar de una sesión: molestias que avisó y si llegó con poca energía. */
function SessionFlags({ session }: { session: TrainingSession }) {
  if (session.molestias.length === 0 && !session.energia_baja) return <span className="muted">—</span>;
  return (
    <span className="row-actions">
      {session.molestias.length > 0 && (
        <span className="badge warning">Molestia: {session.molestias.map(({ zona }) => ZONE_LABELS[zona].toLowerCase()).join(', ')}</span>
      )}
      {session.energia_baja && <span className="badge warning">Poca energía</span>}
    </span>
  );
}

const COLUMNS = (onOpen: (session: TrainingSession) => void): Column<TrainingSession>[] => [
  {
    key: 'iniciada_en',
    header: 'Fecha',
    sortable: true,
    className: 'nowrap',
    render: (session) => (
      <>
        {day.format(Date.parse(session.iniciada_en))}
        <span className="muted small block">{hour.format(Date.parse(session.iniciada_en))}</span>
      </>
    ),
  },
  {
    key: 'rutina',
    header: 'Rutina',
    sortable: true,
    render: (session) => (
      <>
        <strong>{session.rutina}</strong>
        <span className="muted small block">{PLACE_LABELS[session.lugar]}</span>
      </>
    ),
  },
  { key: 'duracion_seg', header: 'Duración', sortable: true, className: 'nowrap', render: (session) => minutes(session.duracion_seg) },
  { key: 'series_hechas', header: 'Series', sortable: true, className: 'nowrap', render: (session) => `${session.series_hechas} de ${session.series_totales}` },
  { key: 'volumen_kg', header: 'Kilos', sortable: true, className: 'nowrap', render: (session) => `${number.format(session.volumen_kg)} kg` },
  { key: 'avisos', header: 'Avisos', render: (session) => <SessionFlags session={session} /> },
  {
    key: 'acciones',
    header: '',
    className: 'actions-cell',
    render: (session) => (
      <span className="row-actions">
        <IconButton icon="list" label="Ver ejercicios y series" onClick={() => onOpen(session)} />
      </span>
    ),
  },
];

interface Page {
  sessions: TrainingSession[];
  total: number;
}

/**
 * Lo que el cliente entrenó con la app: resumen de actividad y una tabla de sesiones, paginada y ordenada en
 * la base de datos (crece con cada entrenamiento). El detalle de cada sesión se abre con su botón.
 */
export function TrainingHistory({ clientId, activity }: { clientId: string; activity?: Activity }) {
  const toast = useToast();
  const [result, setResult] = useState<Page>();
  const [sort, setSort] = useState<Sort>({ column: 'iniciada_en', direction: 'desc' });
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<TrainingSession>();
  const target = activity?.horas_reevaluacion;
  const hours = activity?.horas_desde_evaluacion ?? 0;

  useEffect(() => {
    let current = true;
    supabase
      .from('sesiones_entrenamiento')
      .select(SESSION_SELECT, { count: 'exact' })
      .eq('cliente_id', clientId)
      .order(sort.column, { ascending: sort.direction === 'asc' })
      .order('iniciada_en', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
      .returns<TrainingSession[]>()
      .then(({ data, count, error }) => {
        if (!current) return;
        if (error) {
          toast.error(errorMessage(error));
          return;
        }
        setResult({ sessions: data, total: count ?? 0 });
      });
    return () => {
      current = false;
    };
  }, [clientId, sort, page, toast]);

  return (
    <article className="card">
      <h2>Entrenamientos</h2>
      <div className="stat-row">
        <div className="stat">
          <span className="muted small">Última sesión</span>
          <strong>{lastSessionText(activity)}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Últimos 30 días</span>
          <strong>
            {activity?.sesiones_30_dias ?? 0} {activity?.sesiones_30_dias === 1 ? 'sesión' : 'sesiones'}
          </strong>
        </div>
        <div className="stat">
          <span className="muted small">Horas desde la evaluación</span>
          <strong className={target && hours >= target ? 'accent' : undefined}>
            {number.format(hours)}
            {target ? ` de ${target} h` : ' h'}
            {target && hours >= target ? ' · toca reevaluar' : ''}
          </strong>
        </div>
      </div>

      <div className="table-scroll">
        <TableView
          className="table compact history-table"
          columns={COLUMNS(setOpen)}
          rows={result?.sessions ?? []}
          rowKey={(session) => session.id}
          onRowClick={setOpen}
          offset={page * PAGE_SIZE}
          sort={sort}
          onSort={(column) => {
            setSort(nextSort(sort, column));
            setPage(0);
          }}
          empty={result ? 'Las sesiones aparecen aquí cuando el cliente las termina en la app.' : 'Cargando…'}
        />
      </div>
      <Pagination page={page} pageSize={PAGE_SIZE} total={result?.total ?? 0} onPage={setPage} />

      {open && <SessionDialog session={open} onClose={() => setOpen(undefined)} />}
    </article>
  );
}

/** Cada ejercicio de la sesión con sus series y cómo le pareció al cliente. */
function SessionDialog({ session, onClose }: { session: TrainingSession; onClose: () => void }) {
  return (
    <Dialog
      title={`${session.rutina} · ${dateTime.format(Date.parse(session.iniciada_en))}`}
      onClose={onClose}
      wide
      actions={
        <button type="button" className="button secondary" onClick={onClose}>
          Cerrar
        </button>
      }
    >
      <p className="muted small hint-below">
        {PLACE_LABELS[session.lugar]} · {minutes(session.duracion_seg)} · {session.series_hechas} de {session.series_totales} series ·{' '}
        {number.format(session.volumen_kg)} kg levantados
      </p>
      <table className="table compact history-table">
        <thead>
          <tr>
            <th>Ejercicio</th>
            <th>Series</th>
            <th>Esfuerzo</th>
          </tr>
        </thead>
        <tbody>
          {session.ejercicios.map((exercise, index) => (
            <tr key={index} className="static-row">
              <td>
                {exercise.nombre}
                {exercise.reemplazo_de && <span className="muted small block">En lugar de {exercise.reemplazo_de}</span>}
              </td>
              <td>
                {exercise.series.length === 0 ? (
                  <span className="muted">No lo hizo</span>
                ) : (
                  <span className="set-list">
                    {exercise.series.map((set, setIndex) => (
                      <span key={setIndex}>{describeSet(exercise.medida, set)}</span>
                    ))}
                  </span>
                )}
              </td>
              <td className="nowrap">{exercise.esfuerzo ? EFFORT_LABELS[exercise.esfuerzo] : <span className="muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {session.energia_baja && <p className="notice notice-warning small">Llegó con poca energía: la app le bajó una serie y la carga.</p>}
      {session.molestias.length > 0 && (
        <p className="notice notice-warning small">
          Avisó molestia en {session.molestias.map(({ zona, intensidad }) => `${ZONE_LABELS[zona].toLowerCase()} (${intensidad === 'strong' ? 'fuerte' : 'leve'})`).join(', ')}.
        </p>
      )}
    </Dialog>
  );
}
