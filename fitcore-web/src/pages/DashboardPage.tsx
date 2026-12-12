import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { formatLongDate, formatShortDate, membershipStatus, PLAN_LABELS, todayInChile } from '@fitcore/shared/membership';
import { money } from '@fitcore/shared/payments';
import { whatsappUrl } from '@fitcore/shared/phone';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { IconButton, IconLink } from '../components/IconButton';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { StatusMessage } from '../components/StatusMessage';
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

/** Filas que muestra cada panel antes de «Ver los N», para que los paneles queden parejos. */
const PANEL_ROWS = 5;

/** Las primeras filas y el botón para ver el resto en el mismo panel. */
function useShowMore<T>(items: T[]) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, PANEL_ROWS);
  const toggle = items.length > PANEL_ROWS && (
    <button type="button" className="link-muted panel-more" onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Ver menos' : `Ver los ${items.length}`}
    </button>
  );
  return { visible, toggle };
}

interface PanelRow {
  id: string;
  /** Si un mismo cliente puede aparecer más de una vez. */
  key?: string;
  /** Si la fila no lleva a la ficha del cliente. */
  to?: string;
  nombre: string;
  /** Segunda línea, bajo el nombre. */
  detail: string;
  /** A la derecha: estado o fecha. */
  aside?: ReactNode;
}

interface PanelProps {
  title: string;
  /** Qué hacer con los clientes de la lista. */
  hint: string;
  empty: string;
  rows: PanelRow[];
}

function PanelHeader({ title, count, action }: { title: string; count: number; action?: ReactNode }) {
  return (
    <div className="card-header">
      <h2>{title}</h2>
      <span className="panel-header-end">
        {action}
        <span className={count > 0 ? 'count-badge is-on' : 'count-badge'}>{count}</span>
      </span>
    </div>
  );
}

/** Nombre arriba y detalle abajo, para que los nombres largos no se partan en columnas angostas. */
function RowText({ nombre, detail }: { nombre: string; detail: string }) {
  return (
    <span className="panel-row-text">
      <strong>{nombre}</strong>
      <span className="muted small">{detail}</span>
    </span>
  );
}

function Panel({ title, hint, empty, rows }: PanelProps) {
  const { visible, toggle } = useShowMore(rows);
  return (
    <article className="card dashboard-panel">
      <PanelHeader title={title} count={rows.length} />
      {rows.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <>
          <p className="muted small hint-below">{hint}</p>
          <ul className="panel-list">
            {visible.map((row) => (
              <li key={row.key ?? row.id}>
                <Link to={row.to ?? `/clientes/${row.id}`} className="panel-row">
                  <RowText nombre={row.nombre} detail={row.detail} />
                  {row.aside}
                </Link>
              </li>
            ))}
          </ul>
          {toggle}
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

// ---------------------------------------------------------------- Admin: ingresos, clientes y controles

interface Contact {
  id: string;
  telefono: string | null;
  correo: string | null;
}

interface AdminData {
  clients: ClientRow[];
  contacts: Map<string, Contact>;
  /** Transferencias avisadas desde la app: el admin las confirma al verlas en el banco. Las de «viene a pagar» son de recepción. */
  transfers: RenewalRequest[];
  /** Clientes que ya avisaron por la app que renuevan (por transferencia o en el gimnasio). */
  requested: Set<string>;
  /** Ventas no anuladas de este mes (caja, altas y pagos en línea). */
  payments: { total: number; creada_en: string }[];
}

async function loadAdmin(): Promise<AdminData> {
  const monthStart = `${todayInChile().slice(0, 8)}01`;
  const [clients, contacts, transfers, payments, requested] = await Promise.all([
    supabase.from('vista_clientes').select('*').eq('activo', true).order('nombre').returns<ClientRow[]>(),
    supabase.from('clientes').select('id, telefono, correo').returns<Contact[]>(),
    supabase
      .from('solicitudes_renovacion')
      .select('id, cliente_id, plan, medio, creada_en, acompanamiento_trainer')
      .is('atendida_en', null)
      .eq('medio', 'transferencia')
      .order('creada_en')
      .returns<RenewalRequest[]>(),
    supabase.from('ventas').select('total, creada_en').is('anulada_en', null).gte('creada_en', monthStart).returns<AdminData['payments']>(),
    supabase.from('solicitudes_renovacion').select('cliente_id').is('atendida_en', null).returns<{ cliente_id: string }[]>(),
  ]);
  const failed = [clients, contacts, transfers, payments, requested].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    clients: clients.data ?? [],
    contacts: new Map((contacts.data ?? []).map((row) => [row.id, row])),
    transfers: transfers.data ?? [],
    requested: new Set((requested.data ?? []).map((row) => row.cliente_id)),
    payments: payments.data ?? [],
  };
}

function AdminDashboard() {
  const profile = useProfile();
  const toast = useToast();
  const [data, setData] = useState<AdminData>();

  useEffect(() => {
    loadAdmin().then(setData, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  if (!data) return <StatusMessage text="Cargando…" />;

  const today = todayInChile();
  const name = (id: string) => data.clients.find((client) => client.id === id)?.nombre ?? 'Cliente';
  const collectedToday = data.payments.filter((sale) => todayInChile(new Date(sale.creada_en)) === today).reduce((sum, sale) => sum + sale.total, 0);
  const collectedMonth = data.payments.reduce((sum, sale) => sum + sale.total, 0);
  /** A quien ya avisó que renueva no hay que recordarle nada. */
  const expiring = data.clients.filter((client) => membershipStatus(client.vence).kind === 'por-vencer' && !data.requested.has(client.id));
  const lapsed = data.clients.filter((client) => {
    const kind = membershipStatus(client.vence).kind;
    return kind === 'vencida' || kind === 'sin-membresia';
  });
  const current = data.clients.length - lapsed.length;

  return (
    <section>
      <PageHeader title="Inicio" subtitle={`Hola, ${profile.nombre.split(' ')[0]}. Ingresos, clientes y lo que requiere tu revisión.`} />

      <div className="stat-row dashboard-stats">
        <Stat label="Cobrado hoy" value={money.format(collectedToday)} />
        <Stat label="Cobrado este mes" value={money.format(collectedMonth)} />
        <Stat label="Con membresía vigente" value={current} />
      </div>

      <div className="dashboard-grid">
        <Panel
          title="Transferencias por confirmar"
          hint="Avisaron por la app que transfirieron. Revisa el banco y confírmalas en su ficha."
          empty="No hay transferencias por confirmar."
          rows={data.transfers.map((request) => ({
            id: request.cliente_id,
            nombre: name(request.cliente_id),
            detail: `${PLAN_LABELS[request.plan]}${request.acompanamiento_trainer ? ' + acompañamiento' : ''}`,
            aside: <span className="muted small">{formatShortDate(todayInChile(new Date(request.creada_en)))}</span>,
          }))}
        />
        <Panel
          title="Por vencer"
          hint="Vencen en los próximos días y no han avisado que renuevan: recuérdaselo."
          empty="Ninguna membresía vence esta semana."
          rows={expiring.map((client) => ({
            id: client.id,
            nombre: client.nombre,
            detail: client.plan ? `Plan ${PLAN_LABELS[client.plan].toLowerCase()}` : '',
            aside: <MembershipBadge lastDay={client.vence} />,
          }))}
        />
        <WinBackPanel clients={lapsed} contacts={data.contacts} />
      </div>
    </section>
  );
}

/** Clientes sin membresía vigente: se les escribe con una oferta para que vuelvan. */
function WinBackPanel({ clients, contacts }: { clients: ClientRow[]; contacts: Map<string, Contact> }) {
  const [offer, setOffer] = useState(DEFAULT_OFFER);
  const [editingOffer, setEditingOffer] = useState(false);
  const { visible, toggle } = useShowMore(clients);
  const message = (nombre: string) => offer.replaceAll('{nombre}', nombre.split(' ')[0]);

  return (
    <article className="card dashboard-panel">
      <PanelHeader
        title="Sin membresía"
        count={clients.length}
        action={
          clients.length > 0 && (
            <IconButton icon={editingOffer ? 'check' : 'edit'} label={editingOffer ? 'Listo' : 'Editar el mensaje de la oferta'} onClick={() => setEditingOffer(!editingOffer)} />
          )
        }
      />
      {clients.length === 0 ? (
        <p className="muted small">Todos los clientes tienen su membresía al día.</p>
      ) : (
        <>
          {editingOffer ? (
            <label className="field hint-below">
              <span>Mensaje de la oferta · {'{nombre}'} se reemplaza por el nombre</span>
              <textarea rows={4} value={offer} onChange={(event) => setOffer(event.target.value)} autoFocus />
            </label>
          ) : (
            <p className="muted small hint-below">Escríbeles por WhatsApp o correo con una oferta para que vuelvan.</p>
          )}
          <ul className="panel-list">
            {visible.map((client) => {
              const contact = contacts.get(client.id);
              const status = membershipStatus(client.vence);
              return (
                <li key={client.id} className="panel-row">
                  <Link to={`/clientes/${client.id}`} className="win-back-name">
                    <RowText nombre={client.nombre} detail={status.kind === 'vencida' ? `Venció hace ${status.daysAgo} días` : 'Nunca tuvo membresía'} />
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
          {toggle}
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

  if (!data) return <StatusMessage text="Cargando…" />;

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

      <div className="stat-row dashboard-stats">
        <Stat label="Alumnos activos" value={data.clients.length} />
        <Stat label="Entrenaron hoy" value={trainedToday} />
        <Stat label="Con acompañamiento" value={new Set(data.agenda.map((block) => block.cliente_id)).size} />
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
            detail: ZONE_LABELS[notice.zona],
            aside: <span className="muted small">{formatShortDate(todayInChile(new Date(notice.creado_en)))}</span>,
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
          rows={memberships.map((client) => ({
            id: client.id,
            nombre: client.nombre,
            detail: client.plan ? `Plan ${PLAN_LABELS[client.plan].toLowerCase()}` : 'Nunca tuvo membresía',
            aside: <MembershipBadge lastDay={client.vence} />,
          }))}
        />
      </div>
    </section>
  );
}
