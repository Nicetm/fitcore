import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { membershipStatus, PLAN_LABELS } from '@fitcore/shared/membership';
import { RENEWAL_CHANNEL_LABELS } from '@fitcore/shared/payments';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Activity, ClientRow, RenewalRequest } from '../lib/types';

/** Días sin entrenar desde los que un alumno aparece como «sin venir». */
const INACTIVE_DAYS = 7;
/** Las vencidas hace más tiempo se consideran clientes que se fueron, no pendientes del día. */
const RECENTLY_EXPIRED_DAYS = 30;

interface Dashboard {
  clients: ClientRow[];
  activity: Map<string, Activity>;
  withPlan: Set<string>;
  notices: { id: number; cliente_id: string; zona: Zone; creado_en: string }[];
  requests: RenewalRequest[];
}

async function loadDashboard(): Promise<Dashboard> {
  const [clients, activity, plans, notices, requests] = await Promise.all([
    supabase.from('vista_clientes').select('*').eq('activo', true).order('nombre').returns<ClientRow[]>(),
    supabase.from('vista_actividad').select('*').returns<Activity[]>(),
    supabase.from('planes').select('cliente_id').returns<{ cliente_id: string }[]>(),
    supabase.from('avisos_zona').select('id, cliente_id, zona, creado_en').eq('estado', 'pendiente').order('creado_en').returns<Dashboard['notices']>(),
    supabase
      .from('solicitudes_renovacion')
      .select('id, cliente_id, plan, medio, creada_en')
      .is('atendida_en', null)
      .order('creada_en')
      .returns<RenewalRequest[]>(),
  ]);
  const failed = [clients, activity, plans, notices, requests].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    clients: clients.data ?? [],
    activity: new Map((activity.data ?? []).map((row) => [row.cliente_id, row])),
    withPlan: new Set((plans.data ?? []).map((row) => row.cliente_id)),
    notices: notices.data ?? [],
    requests: requests.data ?? [],
  };
}

function daysSince(timestamp: string): number {
  return Math.floor((Date.now() - Date.parse(timestamp)) / 86_400_000);
}

interface PanelProps {
  title: string;
  /** Qué hacer con los clientes de la lista. */
  hint: string;
  empty: string;
  rows: { id: string; nombre: string; detail: ReactNode }[];
}

function Panel({ title, hint, empty, rows }: PanelProps) {
  return (
    <article className="card">
      <div className="card-header">
        <h2>{title}</h2>
        <span className={rows.length > 0 ? 'count-badge is-on' : 'count-badge'}>{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <>
          <p className="muted small hint-below">{hint}</p>
          <ul className="panel-list">
            {rows.map((row) => (
              <li key={row.id}>
                <Link to={`/clientes/${row.id}`} className="panel-row">
                  <strong>{row.nombre}</strong>
                  <span className="muted small">{row.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

/** Inicio del personal: lo que requiere atención hoy, sin entrar cliente por cliente. */
export function DashboardPage() {
  const profile = useProfile();
  const toast = useToast();
  const [data, setData] = useState<Dashboard>();

  useEffect(() => {
    loadDashboard().then(setData, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  if (!data) return <p className="muted">Cargando…</p>;

  const name = (id: string) => data.clients.find((client) => client.id === id)?.nombre ?? 'Cliente';
  const memberships = data.clients.filter((client) => {
    const status = membershipStatus(client.vence);
    return status.kind === 'por-vencer' || status.kind === 'sin-membresia' || (status.kind === 'vencida' && status.daysAgo <= RECENTLY_EXPIRED_DAYS);
  });
  const inactive = data.clients.filter((client) => {
    const last = data.activity.get(client.id)?.ultima_sesion;
    return data.withPlan.has(client.id) && membershipStatus(client.vence).kind !== 'vencida' && (!last || daysSince(last) >= INACTIVE_DAYS);
  });
  const reevaluate = data.clients.filter((client) => {
    const activity = data.activity.get(client.id);
    return activity?.horas_reevaluacion != null && activity.horas_desde_evaluacion >= activity.horas_reevaluacion;
  });
  const withoutPlan = data.clients.filter((client) => !data.withPlan.has(client.id));
  const trainedToday = [...data.activity.values()].filter((row) => row.ultima_sesion && daysSince(row.ultima_sesion) === 0).length;

  return (
    <section>
      <PageHeader title="Inicio" subtitle={`Hola, ${profile.nombre.split(' ')[0]}. Esto es lo que requiere atención hoy.`} />

      <div className="stat-row">
        <div className="stat">
          <span className="muted small">{profile.rol === 'trainer' ? 'Alumnos activos' : 'Clientes activos'}</span>
          <strong className="stat-value">{data.clients.length}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Entrenaron hoy</span>
          <strong className="stat-value">{trainedToday}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Membresías por revisar</span>
          <strong className="stat-value">{memberships.length}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Avisos de zonas</span>
          <strong className="stat-value">{data.notices.length}</strong>
        </div>
      </div>

      <div className="dashboard-grid">
        <Panel
          title="Solicitudes de renovación"
          hint="Pidieron renovar desde la app. Al recibir el pago, regístralo en su ficha."
          empty="No hay solicitudes pendientes."
          rows={data.requests.map((request) => ({
            id: request.cliente_id,
            nombre: name(request.cliente_id),
            detail: `${PLAN_LABELS[request.plan]} · ${RENEWAL_CHANNEL_LABELS[request.medio]} · ${new Date(request.creada_en).toLocaleDateString('es-CL')}`,
          }))}
        />
        <Panel
          title="Membresías"
          hint="Por vencer, vencidas en el último mes o sin membresía: coordina la renovación."
          empty="Todas las membresías están al día."
          rows={memberships.map((client) => ({ id: client.id, nombre: client.nombre, detail: <MembershipBadge lastDay={client.vence} /> }))}
        />
        <Panel
          title="Avisos de zonas"
          hint="Avisaron desde la app que una zona a cuidar ya no les molesta. Revísalo en su ficha."
          empty="No hay avisos pendientes."
          rows={data.notices.map((notice) => ({
            id: notice.cliente_id,
            nombre: name(notice.cliente_id),
            detail: `${ZONE_LABELS[notice.zona]} · ${new Date(notice.creado_en).toLocaleDateString('es-CL')}`,
          }))}
        />
        <Panel
          title={`Sin entrenar hace ${INACTIVE_DAYS} días o más`}
          hint="Tienen plan y membresía, pero no han registrado sesiones en la app. Escríbeles."
          empty="Todos los alumnos con plan han entrenado esta semana."
          rows={inactive.map((client) => {
            const last = data.activity.get(client.id)?.ultima_sesion;
            return { id: client.id, nombre: client.nombre, detail: last ? `Última sesión hace ${daysSince(last)} días` : 'Aún no entrena con la app' };
          })}
        />
        <Panel
          title="Toca reevaluar"
          hint="Completaron las horas de entrenamiento indicadas desde su última evaluación."
          empty="Nadie ha completado sus horas todavía."
          rows={reevaluate.map((client) => {
            const activity = data.activity.get(client.id)!;
            return { id: client.id, nombre: client.nombre, detail: `${activity.horas_desde_evaluacion} de ${activity.horas_reevaluacion} h` };
          })}
        />
        <Panel
          title="Sin plan"
          hint="Arma su plan para que puedan entrenar con la app."
          empty="Todos tienen plan."
          rows={withoutPlan.map((client) => ({ id: client.id, nombre: client.nombre, detail: client.trainer_nombre ? `Trainer: ${client.trainer_nombre}` : 'Sin trainer' }))}
        />
      </div>
    </section>
  );
}
