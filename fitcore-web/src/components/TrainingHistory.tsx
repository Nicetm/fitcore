import { ZONE_LABELS } from '@fitcore/shared/catalog';
import { PLACE_LABELS } from '@fitcore/shared/plan';
import type { Activity, TrainingSession } from '../lib/types';

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('es-CL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const EFFORT_LABELS: Record<NonNullable<TrainingSession['ejercicios'][number]['esfuerzo']>, string> = {
  'very-easy': 'muy fácil',
  easy: 'fácil',
  moderate: 'justo',
  failure: 'al fallo',
  missed: 'no llegó',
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

/** Lo que el cliente entrenó con la app: resumen de actividad y cada sesión con sus series. */
export function TrainingHistory({ sessions, activity }: { sessions: TrainingSession[]; activity?: Activity }) {
  const target = activity?.horas_reevaluacion;
  const hours = activity?.horas_desde_evaluacion ?? 0;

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
          <span className="muted small">Desde la evaluación</span>
          <strong className={target && hours >= target ? 'accent' : undefined}>
            {number.format(hours)}
            {target ? ` de ${target} h` : ' h'}
            {target && hours >= target ? ' · toca reevaluar' : ''}
          </strong>
        </div>
      </div>

      {sessions.length === 0 ? (
        <p className="muted small">Las sesiones aparecen aquí cuando el cliente las termina en la app.</p>
      ) : (
        <ul className="session-list">
          {sessions.map((session) => (
            <li key={session.id}>
              <details className="session">
                <summary>
                  <span className="session-main">
                    <strong>{session.rutina}</strong>
                    <span className="muted small">
                      {dateTime.format(Date.parse(session.iniciada_en))} · {PLACE_LABELS[session.lugar]}
                    </span>
                  </span>
                  <span className="muted small session-figures">
                    {minutes(session.duracion_seg)} · {session.series_hechas}/{session.series_totales} series · {number.format(session.volumen_kg)} kg
                  </span>
                  {session.molestias.length > 0 && (
                    <span className="badge warning">
                      Molestia: {session.molestias.map(({ zona }) => ZONE_LABELS[zona].toLowerCase()).join(', ')}
                    </span>
                  )}
                </summary>
                <table className="table compact session-table">
                  <tbody>
                    {session.ejercicios.map((exercise, index) => (
                      <tr key={index}>
                        <td>
                          {exercise.nombre}
                          {exercise.reemplazo_de && <span className="muted small block">En lugar de {exercise.reemplazo_de}</span>}
                        </td>
                        <td>{exercise.series.length === 0 ? <span className="muted">No lo hizo</span> : exercise.series.map((set) => describeSet(exercise.medida, set)).join(' · ')}</td>
                        <td className="muted">{exercise.esfuerzo ? EFFORT_LABELS[exercise.esfuerzo] : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {session.energia_baja && <p className="muted small">Llegó con poca energía: la app bajó una serie y la carga.</p>}
              </details>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
