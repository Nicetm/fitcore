import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { formatLongDate, membershipStatus, PLAN_LABELS, todayInChile } from '@fitcore/shared/membership';
import { money, RENEWAL_CHANNEL_LABELS } from '@fitcore/shared/payments';
import { whatsappUrl } from '@fitcore/shared/phone';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { IconLink } from '../components/IconButton';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { describeBlocks } from '../lib/companion';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Activity, ClientRow, CompanionBlock, RenewalRequest } from '../lib/types';

/** Días sin entrenar desde los que un alumno aparece como «sin venir». */
const INACTIVE_DAYS = 7;
/** Las vencidas hace más tiempo se consideran clientes que se fueron, no pendientes del día. */
const RECENTLY_EXPIRED_DAYS = 30;

const DEFAULT_OFFER = 'Hola {nombre}, te echamos de menos en FitCore. Vuelve este mes y retoma tu plan donde lo dejaste. ¿Te reservo un cupo?';

function daysSince(timestamp: string): number {
  return Math.floor((Date.now() - Date.parse(timestamp)) / 86_400_000);
}

interface PanelProps {
  title: string;
  /** Qué hacer con los clientes de la lista. */
  hint: string;
  empty: string;
  /** `key` si un mismo cliente puede aparecer más de una vez. */
  rows: { id: string; key?: string; nombre: string; detail: ReactNode }[];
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
              <li key={row.key ?? row.id}>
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

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <strong className="stat-value">{value}</strong>
    </div>
  );
}

/** Inicio: lo que requiere atención hoy. El admin ve la caja y los clientes; el trainer, sus alumnos. */
export function DashboardPage() {
  const profile = useProfile();
  return profile.rol === 'admin' ? <AdminDashboard /> : <TrainerDashboard />;
}

// ---------------------------------------------------------------- Admin: caja y clientes

interface Contact {
  id: string;
  telefono: string | null;
  correo: string | null;
}

interface AdminData {
  clients: ClientRow[];
  contacts: Map<string, Contact>;
  requests: RenewalRequest[];
  /** Membresías y acompañamientos pagados registrados este mes (monto y cuándo se registraron). */
  payments: { monto: number; registrado_en: string }[];
}

async function loadAdmin(): Promise<AdminData> {
  const monthStart = `${todayInChile().slice(0, 8)}01`;
  const [clients, contacts, requests, payments, companionships] = await Promise.all([
    supabase.from('vista_clientes').select('*').eq('activo', true).order('nombre').returns<ClientRow[]>(),
    supabase.from('clientes').select('id, telefono, correo').returns<Contact[]>(),
    supabase
      .from('solicitudes_renovacion')
      .select('id, cliente_id, plan, medio, creada_en, acompanamiento_trainer')
      .is('atendida_en', null)
      .order('creada_en')
      .returns<RenewalRequest[]>(),
    supabase.from('membresias').select('monto, registrado_en').gte('registrado_en', monthStart).returns<AdminData['payments']>(),
    supabase
      .from('acompanamientos')
      .select('monto, registrado_en')
      .eq('tipo', 'pagado')
      .gte('registrado_en', monthStart)
      .returns<AdminData['payments']>(),
  ]);
  const failed = [clients, contacts, requests, payments, companionships].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    clients: clients.data ?? [],
    contacts: new Map((contacts.data ?? []).map((row) => [row.id, row])),
    requests: requests.data ?? [],
    payments: [...(payments.data ?? []), ...(companionships.data ?? [])],
  };
}

function AdminDashboard() {
  const profile = useProfile();
  const toast = useToast();
  const [data, setData] = useState<AdminData>();

  useEffect(() => {
    loadAdmin().then(setData, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  if (!data) return <p className="muted">Cargando…</p>;

  const today = todayInChile();
  const name = (id: string) => data.clients.find((client) => client.id === id)?.nombre ?? 'Cliente';
  const collectedToday = data.payments.filter((payment) => todayInChile(new Date(payment.registrado_en)) === today).reduce((sum, payment) => sum + payment.monto, 0);
  const collectedMonth = data.payments.reduce((sum, payment) => sum + payment.monto, 0);
  const expiring = data.clients.filter((client) => membershipStatus(client.vence).kind === 'por-vencer');
  const lapsed = data.clients.filter((client) => {
    const kind = membershipStatus(client.vence).kind;
    return kind === 'vencida' || kind === 'sin-membresia';
  });
  const current = data.clients.length - lapsed.length;

  return (
    <section>
      <PageHeader title="Inicio" subtitle={`Hola, ${profile.nombre.split(' ')[0]}. La caja y los clientes de hoy.`} />

      <div className="stat-row">
        <Stat label="Cobrado hoy" value={money.format(collectedToday)} />
        <Stat label="Cobrado este mes" value={money.format(collectedMonth)} />
        <Stat label="Con membresía vigente" value={current} />
        <Stat label="Solicitudes de renovación" value={data.requests.length} />
      </div>

      <div className="dashboard-grid">
        <Panel
          title="Solicitudes de renovación"
          hint="Pidieron renovar desde la app. Al recibir el pago, regístralo en su ficha."
          empty="No hay solicitudes pendientes."
          rows={data.requests.map((request) => ({
            id: request.cliente_id,
            nombre: name(request.cliente_id),
            detail: `${PLAN_LABELS[request.plan]}${request.acompanamiento_trainer ? ' + acompañamiento' : ''} · ${RENEWAL_CHANNEL_LABELS[request.medio]} · ${new Date(request.creada_en).toLocaleDateString('es-CL')}`,
          }))}
        />
        <Panel
          title="Por vencer"
          hint="Vencen en los próximos días: recuérdales renovar."
          empty="Ninguna membresía vence esta semana."
          rows={expiring.map((client) => ({ id: client.id, nombre: client.nombre, detail: <MembershipBadge lastDay={client.vence} /> }))}
        />
        <WinBackPanel clients={lapsed} contacts={data.contacts} />
      </div>
    </section>
  );
}

/** Clientes sin membresía vigente: se les escribe con una oferta para que vuelvan. */
function WinBackPanel({ clients, contacts }: { clients: ClientRow[]; contacts: Map<string, Contact> }) {
  const [offer, setOffer] = useState(DEFAULT_OFFER);
  const message = (nombre: string) => offer.replaceAll('{nombre}', nombre.split(' ')[0]);

  return (
    <article className="card win-back">
      <div className="card-header">
        <h2>Sin membresía</h2>
        <span className={clients.length > 0 ? 'count-badge is-on' : 'count-badge'}>{clients.length}</span>
      </div>
      {clients.length === 0 ? (
        <p className="muted small">Todos los clientes tienen su membresía al día.</p>
      ) : (
        <>
          <label className="field">
            <span>Mensaje de la oferta · {'{nombre}'} se reemplaza por el nombre</span>
            <textarea rows={3} value={offer} onChange={(event) => setOffer(event.target.value)} />
          </label>
          <ul className="panel-list">
            {clients.map((client) => {
              const contact = contacts.get(client.id);
              const status = membershipStatus(client.vence);
              return (
                <li key={client.id} className="panel-row">
                  <Link to={`/clientes/${client.id}`} className="win-back-name">
                    <strong>{client.nombre}</strong>
                    <span className="muted small">{status.kind === 'vencida' ? `Venció hace ${status.daysAgo} días` : 'Nunca tuvo membresía'}</span>
                  </Link>
                  <span className="win-back-actions">
                    {contact?.telefono && <IconLink icon="message" label="Enviar oferta por WhatsApp" href={whatsappUrl(contact.telefono, message(client.nombre))} />}
                    {contact?.correo && (
                      <IconLink
                        icon="mail"
                        label="Enviar oferta por correo"
                        href={`mailto:${contact.correo}?subject=${encodeURIComponent('Vuelve a FitCore')}&body=${encodeURIComponent(message(client.nombre))}`}
                      />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- Trainer: sus alumnos

interface TrainerData {
  clients: ClientRow[];
  activity: Map<string, Activity>;
  withPlan: Set<string>;
  notices: { id: number; cliente_id: string; zona: Zone; creado_en: string }[];
  /** Bloques de acompañamiento pagados, vigentes o por empezar. */
  agenda: CompanionBlock[];
}

async function loadTrainer(trainerId: string): Promise<TrainerData> {
  const [clients, activity, plans, notices, agenda] = await Promise.all([
    supabase.from('vista_clientes').select('*').eq('activo', true).order('nombre').returns<ClientRow[]>(),
    supabase.from('vista_actividad').select('*').returns<Activity[]>(),
    supabase.from('planes').select('cliente_id').returns<{ cliente_id: string }[]>(),
    supabase.from('avisos_zona').select('id, cliente_id, zona, creado_en').eq('estado', 'pendiente').order('creado_en').returns<TrainerData['notices']>(),
    supabase
      .from('bloques_acompanamiento')
      .select('cliente_id, trainer_id, dia, hora, inicio, termino, acompanamiento_id, solicitud_id')
      .eq('trainer_id', trainerId)
      .not('acompanamiento_id', 'is', null)
      .gte('termino', todayInChile())
      .order('inicio')
      .returns<CompanionBlock[]>(),
  ]);
  const failed = [clients, activity, plans, notices, agenda].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    clients: clients.data ?? [],
    activity: new Map((activity.data ?? []).map((row) => [row.cliente_id, row])),
    withPlan: new Set((plans.data ?? []).map((row) => row.cliente_id)),
    notices: notices.data ?? [],
    agenda: agenda.data ?? [],
  };
}

/** Un renglón por alumno y período: sus bloques semanales y desde/hasta cuándo. */
function agendaRows(agenda: CompanionBlock[], name: (id: string) => string): PanelProps['rows'] {
  const groups = new Map<string, CompanionBlock[]>();
  for (const block of agenda) {
    const key = `${block.cliente_id}:${block.acompanamiento_id}`;
    groups.set(key, [...(groups.get(key) ?? []), block]);
  }
  const today = todayInChile();
  return [...groups.entries()].map(([key, blocks]) => {
    const [{ cliente_id, inicio, termino }] = blocks;
    const period = inicio > today ? `desde el ${formatLongDate(inicio)}` : `hasta el ${formatLongDate(termino)}`;
    return { id: cliente_id, key, nombre: name(cliente_id), detail: `${describeBlocks(blocks)} · ${period}` };
  });
}

function TrainerDashboard() {
  const profile = useProfile();
  const toast = useToast();
  const [data, setData] = useState<TrainerData>();

  useEffect(() => {
    loadTrainer(profile.id).then(setData, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [profile.id, toast]);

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
        <Stat label="Alumnos activos" value={data.clients.length} />
        <Stat label="Entrenaron hoy" value={trainedToday} />
        <Stat label="Membresías por revisar" value={memberships.length} />
        <Stat label="Avisos de zonas" value={data.notices.length} />
      </div>

      <div className="dashboard-grid">
        <Panel
          title="Acompañamiento en el gimnasio"
          hint="Tus alumnos con acompañamiento pagado y sus horarios de cada semana."
          empty="Nadie tiene acompañamiento pagado. Publica tus horarios en Mi perfil para que te elijan desde la app."
          rows={agendaRows(data.agenda, name)}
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
          rows={withoutPlan.map((client) => ({ id: client.id, nombre: client.nombre, detail: 'Sin plan de entrenamiento' }))}
        />
        <Panel
          title="Membresías"
          hint="Por vencer, vencidas en el último mes o sin membresía: recuérdales renovar en recepción."
          empty="Todas las membresías están al día."
          rows={memberships.map((client) => ({ id: client.id, nombre: client.nombre, detail: <MembershipBadge lastDay={client.vence} /> }))}
        />
      </div>
    </section>
  );
}
