import { EQUIPMENT_LABELS, ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { normalizeEmail } from '@fitcore/shared/email';
import {
  formatLongDate,
  formatShortDate,
  membershipStatus,
  PLAN_LABELS,
  planLastDay,
  renewalStart,
  todayInChile,
  type MembershipPlan,
} from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { formatPhone, formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { GOAL_LABELS, PLACE_LABELS, type PlanPlace } from '@fitcore/shared/plan';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { TrainingHistory } from '../components/TrainingHistory';
import { describeBlocks } from '../lib/companion';
import { useNotices } from '../lib/notices';
import { useCompanionPrice, usePlanPrices } from '../lib/prices';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type {
  Activity,
  Assignment,
  ClientDetail,
  CompanionBlock,
  Companionship,
  Evaluation,
  Membership,
  PlanSummary,
  RenewalRequest,
  StaffMember,
  TrainingSession,
} from '../lib/types';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

const PLACES: PlanPlace[] = ['gimnasio', 'casa'];
/** Sesiones de la app que se muestran en la ficha, las más recientes primero. */
const RECENT_SESSIONS = 15;

interface ClientData {
  nombre: string;
  activo: boolean;
  detail: ClientDetail;
  memberships: Membership[];
  assignments: Assignment[];
  companionships: Companionship[];
  staff: StaffMember[];
  /** Solicitud de renovación abierta desde la app. */
  request?: RenewalRequest;
  /** Horarios de acompañamiento: los pagados y los reservados por la solicitud abierta. */
  blocks: CompanionBlock[];
  /** Salud y entrenamiento: solo los carga el trainer (el admin lleva la parte comercial). */
  health?: HealthData;
}

interface HealthData {
  sessions: TrainingSession[];
  activity?: Activity;
  evaluations: Evaluation[];
  plans: PlanSummary[];
  zoneNotices: ZoneNotice[];
}

/** Aviso del cliente desde la app: una zona a cuidar ya no le molesta. */
interface ZoneNotice {
  id: number;
  zona: Zone;
  creado_en: string;
}

async function loadHealth(id: string): Promise<HealthData> {
  const [evaluations, plans, zoneNotices, sessions, activity] = await Promise.all([
    supabase.from('evaluaciones').select('*').eq('cliente_id', id).order('fecha', { ascending: false }).order('id', { ascending: false }).returns<Evaluation[]>(),
    supabase.from('planes').select('lugar, actualizado_en, rutinas(id)').eq('cliente_id', id).returns<PlanSummary[]>(),
    supabase.from('avisos_zona').select('id, zona, creado_en').eq('cliente_id', id).eq('estado', 'pendiente').order('creado_en').returns<ZoneNotice[]>(),
    supabase
      .from('sesiones_entrenamiento')
      .select('id, rutina, lugar, iniciada_en, duracion_seg, series_hechas, series_totales, volumen_kg, energia_baja, molestias, ejercicios')
      .eq('cliente_id', id)
      .order('iniciada_en', { ascending: false })
      .limit(RECENT_SESSIONS)
      .returns<TrainingSession[]>(),
    supabase.from('vista_actividad').select('*').eq('cliente_id', id).maybeSingle<Activity>(),
  ]);
  const failed = [evaluations, plans, zoneNotices, sessions, activity].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    sessions: sessions.data ?? [],
    activity: activity.data ?? undefined,
    evaluations: evaluations.data ?? [],
    plans: plans.data ?? [],
    zoneNotices: zoneNotices.data ?? [],
  };
}

async function loadClient(id: string, withHealth: boolean): Promise<ClientData> {
  const [profile, detail, memberships, assignments, companionships, staff, request, blocks, health] = await Promise.all([
    supabase.from('perfiles').select('nombre, activo').eq('id', id).single<{ nombre: string; activo: boolean }>(),
    supabase.from('clientes').select('id, rut, fecha_nacimiento, telefono, correo, consentimiento_en').eq('id', id).single<ClientDetail>(),
    supabase
      .from('membresias')
      .select('id, plan, inicio, vence, monto, forma_pago, registrado_en')
      .eq('cliente_id', id)
      .order('vence', { ascending: false })
      .returns<Membership[]>(),
    supabase.from('asignaciones').select('id, trainer_id, desde, hasta').eq('cliente_id', id).order('desde', { ascending: false }).returns<Assignment[]>(),
    supabase
      .from('acompanamientos')
      .select('id, trainer_id, tipo, inicio, termino, monto')
      .eq('cliente_id', id)
      .order('termino', { ascending: false })
      .returns<Companionship[]>(),
    supabase.from('perfiles').select('id, nombre, rol, activo').in('rol', ['admin', 'trainer']).returns<StaffMember[]>(),
    supabase
      .from('solicitudes_renovacion')
      .select('id, cliente_id, plan, medio, creada_en, acompanamiento_trainer')
      .eq('cliente_id', id)
      .is('atendida_en', null)
      .maybeSingle<RenewalRequest>(),
    supabase
      .from('bloques_acompanamiento')
      .select('cliente_id, trainer_id, dia, hora, inicio, termino, acompanamiento_id, solicitud_id')
      .eq('cliente_id', id)
      .returns<CompanionBlock[]>(),
    withHealth ? loadHealth(id) : undefined,
  ]);
  const failed = [profile, detail, memberships, assignments, companionships, staff, request, blocks].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    nombre: profile.data!.nombre,
    activo: profile.data!.activo,
    detail: detail.data!,
    memberships: memberships.data ?? [],
    assignments: assignments.data ?? [],
    companionships: companionships.data ?? [],
    staff: staff.data ?? [],
    request: request.data ?? undefined,
    blocks: blocks.data ?? [],
    health,
  };
}

export function ClientPage() {
  const { id = '' } = useParams();
  const profile = useProfile();
  const [data, setData] = useState<ClientData>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState<string>();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [confirmingStatus, setConfirmingStatus] = useState(false);
  const toast = useToast();
  /** El trainer lleva la salud y el entrenamiento; el admin, la parte comercial. */
  const isTrainer = profile.rol === 'trainer';

  const { reload: reloadNotices } = useNotices();

  // Al registrar un pago o revisar un aviso de zona, la campana también se actualiza.
  const reload = useCallback(() => {
    loadClient(id, isTrainer).then(setData, (caught: unknown) => {
      setLoadFailed(true);
      toast.error(errorMessage(caught));
    });
    reloadNotices();
  }, [id, isTrainer, toast, reloadNotices]);

  useEffect(reload, [reload]);

  const resetPassword = async () => {
    setConfirmingReset(false);
    try {
      const result = await invoke<{ claveTemporal: string }>('restablecer-clave', { clienteId: id });
      setTemporaryPassword(result.claveTemporal);
    } catch (caught) {
      toast.error(errorMessage(caught));
    }
  };

  const changeStatus = async (active: boolean) => {
    setConfirmingStatus(false);
    const { error: statusError } = await supabase.rpc('cambiar_estado_persona', { p_persona: id, p_activo: active });
    if (statusError) {
      toast.error(errorMessage(statusError));
      return;
    }
    toast.success(active ? 'Cuenta activada.' : 'Cuenta desactivada.');
    reload();
  };

  const resolveNotice = async (noticeId: number, approve: boolean) => {
    const { error: resolveError } = await supabase.rpc('resolver_aviso_zona', { p_aviso: noticeId, p_aprobar: approve });
    if (resolveError) {
      toast.error(errorMessage(resolveError));
      return;
    }
    toast.success(approve ? 'Zona quitada de las zonas a cuidar.' : 'La zona se mantiene como zona a cuidar.');
    reload();
  };

  if (!data) return <p className="muted">{loadFailed ? 'No se pudo cargar el cliente.' : 'Cargando…'}</p>;

  const staffName = (staffId: string) => data.staff.find((member) => member.id === staffId)?.nombre ?? '—';
  const currentAssignment = data.assignments.find((assignment) => assignment.hasta === null);
  const isAdmin = profile.rol === 'admin';
  /** El acompañamiento más reciente (la lista viene ordenada por término descendente). */
  const companionship = data.companionships[0];
  const companionBlocks = (companionshipId: number) => data.blocks.filter((block) => block.acompanamiento_id === companionshipId);
  const requestBlocks = data.request ? data.blocks.filter((block) => block.solicitud_id === data.request?.id) : [];

  return (
    <section>
      <PageHeader
        title={data.nombre}
        back={{ to: '/clientes', label: profile.rol === 'trainer' ? 'Mis alumnos' : 'Clientes' }}
        subtitle={
          <>
            RUT {formatRut(data.detail.rut)}
            {!data.activo && <span className="badge danger badge-inline">Cuenta desactivada</span>}
          </>
        }
        actions={
          <>
            {isAdmin && (
              <button type="button" className="button secondary" onClick={() => setConfirmingStatus(true)}>
                {data.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
              </button>
            )}
            <button type="button" className="button secondary" onClick={() => setConfirmingReset(true)}>
              Restablecer clave
            </button>
          </>
        }
      />

      {confirmingStatus && (
        <ConfirmDialog
          title={data.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
          message={
            data.activo
              ? `${data.nombre} no podrá entrar a la app ni descargar su plan. Su historial se conserva y puedes volver a activarla cuando quieras.`
              : `${data.nombre} podrá volver a entrar a la app con su clave actual.`
          }
          confirmLabel={data.activo ? 'Desactivar' : 'Activar'}
          danger={data.activo}
          onCancel={() => setConfirmingStatus(false)}
          onConfirm={() => void changeStatus(!data.activo)}
        />
      )}

      {confirmingReset && (
        <ConfirmDialog
          title="Restablecer clave"
          message={`Se genera una clave temporal nueva para ${data.nombre}. La clave actual deja de funcionar y deberá crear una propia al entrar a la app.`}
          confirmLabel="Generar clave temporal"
          onCancel={() => setConfirmingReset(false)}
          onConfirm={() => void resetPassword()}
        />
      )}

      {data.health?.zoneNotices.map((notice) => (
        <div key={notice.id} className="notice notice-actions">
          <span>
            El cliente avisó desde la app que <strong>{ZONE_LABELS[notice.zona].toLowerCase()}</strong> ya no le molesta (
            {new Date(notice.creado_en).toLocaleDateString('es-CL')}). Si lo apruebas, deja de ser zona a cuidar.
          </span>
          <div className="actions">
            <button type="button" className="button secondary" onClick={() => void resolveNotice(notice.id, false)}>
              Mantener
            </button>
            <button type="button" className="button" onClick={() => void resolveNotice(notice.id, true)}>
              Quitar zona
            </button>
          </div>
        </div>
      ))}

      {/*
        Trainer: lo que usa a diario (planes, evaluación, entrenamientos) a la izquierda y lo administrativo a la derecha.
        Admin: membresía y pagos primero; no ve salud ni entrenamiento.
      */}
      <div className="client-layout">
        <div className="client-column">
          {data.health ? (
            <>
              <PlansCard clientId={id} plans={data.health.plans} hasEvaluation={data.health.evaluations.length > 0} />

              <article className="card">
                <div className="card-header">
                  <h2>Evaluación</h2>
                  <Link to={`/clientes/${id}/evaluacion`} className="button secondary with-icon">
                    <Icon name="plus" />
                    Nueva evaluación
                  </Link>
                </div>
                <EvaluationSummary evaluations={data.health.evaluations} staffName={staffName} />
              </article>

              <TrainingHistory sessions={data.health.sessions} activity={data.health.activity} />
            </>
          ) : (
            <>
              <MembershipCard
                clientId={id}
                memberships={data.memberships}
                request={data.request}
                requestBlocks={requestBlocks}
                staffName={staffName}
                editable
                onChanged={reload}
              />
              <ClientDataCard name={data.nombre} detail={data.detail} onSaved={reload} />
            </>
          )}
        </div>

        <aside className="client-column">
          {data.health && (
            <MembershipCard
              clientId={id}
              memberships={data.memberships}
              request={data.request}
              requestBlocks={requestBlocks}
              staffName={staffName}
              onChanged={reload}
            />
          )}

          <article className="card">
            <h2>Personal trainer</h2>
            <p>{currentAssignment ? <strong>{staffName(currentAssignment.trainer_id)}</strong> : <span className="muted">Sin trainer asignado</span>}</p>
            <History
              headers={['Trainer', 'Desde', 'Hasta']}
              rows={data.assignments.map((assignment) => [
                staffName(assignment.trainer_id),
                formatShortDate(assignment.desde),
                assignment.hasta ? formatShortDate(assignment.hasta) : 'Actual',
              ])}
            />
            {isAdmin && (
              <ReassignForm
                clientId={id}
                trainers={data.staff.filter((member) => member.rol === 'trainer' && member.activo)}
                currentId={currentAssignment?.trainer_id}
                onDone={reload}
              />
            )}
          </article>

          <article className="card">
            <h2>Acompañamiento personal</h2>
            {companionship ? (
              <dl className="details">
                <Detail
                  label={companionship.tipo === 'incluido' ? 'Incluido con el alta (1er mes)' : 'Pagado'}
                  value={`${staffName(companionship.trainer_id)} · ${formatShortDate(companionship.inicio)} al ${formatShortDate(companionship.termino)}`}
                />
                {companionBlocks(companionship.id).length > 0 && <Detail label="Horarios en el gimnasio" value={describeBlocks(companionBlocks(companionship.id))} />}
              </dl>
            ) : (
              <p className="muted">Sin acompañamiento.</p>
            )}
            <History
              headers={['Período', 'Trainer', 'Pago']}
              rows={data.companionships.map((item) => [
                `${formatShortDate(item.inicio)} – ${formatShortDate(item.termino)}`,
                staffName(item.trainer_id),
                item.monto === null ? 'Incluido' : money.format(item.monto),
              ])}
            />
          </article>

          {data.health && <ClientDataCard name={data.nombre} detail={data.detail} onSaved={reload} />}
        </aside>
      </div>

      {temporaryPassword && (
        <TemporaryPassword
          title="Clave restablecida"
          login={`RUT ${formatRut(data.detail.rut)}`}
          password={temporaryPassword}
          note="El cliente entra con esta clave y crea una nueva al ingresar."
          onClose={() => setTemporaryPassword(undefined)}
        />
      )}
    </section>
  );
}

/** Planes por lugar: cada uno lleva al editor. El de casa es opcional. */
function PlansCard({ clientId, plans, hasEvaluation }: { clientId: string; plans: PlanSummary[]; hasEvaluation: boolean }) {
  return (
    <article className="card">
      <h2>Planes de entrenamiento</h2>
      {!hasEvaluation && <p className="muted small hint-below">Registra la evaluación antes de armar los planes.</p>}
      <div className="plan-links">
        {PLACES.map((place) => {
          const plan = plans.find((candidate) => candidate.lugar === place);
          return (
            <Link key={place} to={`/clientes/${clientId}/plan/${place}`} className="plan-link">
              <span className="plan-link-text">
                <strong>{PLACE_LABELS[place]}</strong>
                <span className="muted small">
                  {plan
                    ? `${plan.rutinas.length} ${plan.rutinas.length === 1 ? 'rutina' : 'rutinas'} · actualizado el ${new Date(plan.actualizado_en).toLocaleDateString('es-CL')}`
                    : place === 'casa'
                      ? 'Opcional · sin plan'
                      : 'Sin plan'}
                </span>
              </span>
              <span className="accent with-icon small">
                {plan ? 'Editar' : 'Armar'}
                <Icon name="chevron" size={16} />
              </span>
            </Link>
          );
        })}
      </div>
    </article>
  );
}

/**
 * Datos personales y de contacto. El correo es por donde el cliente recupera su clave desde la app.
 * El RUT es su usuario para entrar: lo cambia `cambiar-rut`, que actualiza también el acceso.
 */
function ClientDataCard({ name, detail, onSaved }: { name: string; detail: ClientDetail; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [rut, setRut] = useState(formatRut(detail.rut));
  const [nombre, setNombre] = useState(name);
  const [fechaNacimiento, setFechaNacimiento] = useState(detail.fecha_nacimiento ?? '');
  const [correo, setCorreo] = useState(detail.correo ?? '');
  const [telefono, setTelefono] = useState(formatPhoneInput(detail.telefono ?? ''));
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedRut = normalizeRut(rut);
    if (!normalizedRut) {
      toast.error('RUT inválido. Revisa el dígito verificador.');
      return;
    }
    const email = normalizeEmail(correo);
    if (!email) {
      toast.error('Correo inválido.');
      return;
    }
    const phone = telefono.trim() === '' ? null : normalizePhone(telefono);
    if (phone === undefined) {
      toast.error(INVALID_PHONE_MESSAGE);
      return;
    }
    setSaving(true);
    if (normalizedRut !== detail.rut) {
      try {
        await invoke('cambiar-rut', { clienteId: detail.id, rut: normalizedRut });
      } catch (error) {
        setSaving(false);
        toast.error(errorMessage(error));
        return;
      }
    }
    const results = await Promise.all([
      supabase.rpc('actualizar_cliente', { p_cliente: detail.id, p_nombre: nombre, p_fecha_nacimiento: fechaNacimiento || null }),
      supabase.rpc('actualizar_contacto', { p_cliente: detail.id, p_correo: email, p_telefono: phone }),
    ]);
    setSaving(false);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      toast.error(errorMessage(failed.error));
      return;
    }
    toast.success('Datos del cliente guardados.');
    setEditing(false);
    onSaved();
  };

  return (
    <article className="card">
      <div className="card-header">
        <h2>Datos del cliente</h2>
        {!editing && (
          <button type="button" className="link" onClick={() => setEditing(true)}>
            Editar
          </button>
        )}
      </div>
      {!detail.correo && !editing && <p className="notice">Sin correo: el cliente no puede recuperar su clave desde la app.</p>}
      {editing ? (
        <form className="form-card" onSubmit={(event) => void save(event)}>
          <label className="field">
            <span>RUT</span>
            <input value={rut} onChange={(event) => setRut(formatRutInput(event.target.value))} maxLength={12} required />
            {normalizeRut(rut) !== null && normalizeRut(rut) !== detail.rut && <small className="muted">El cliente entrará a la app con este RUT.</small>}
          </label>
          <label className="field">
            <span>Nombre completo</span>
            <input value={nombre} onChange={(event) => setNombre(event.target.value)} required />
          </label>
          <label className="field">
            <span>Fecha de nacimiento</span>
            <input type="date" value={fechaNacimiento} onChange={(event) => setFechaNacimiento(event.target.value)} />
          </label>
          <label className="field">
            <span>Correo</span>
            <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} required />
          </label>
          <label className="field">
            <span>Teléfono</span>
            <input
              type="tel"
              value={telefono}
              maxLength={PHONE_INPUT_MAX_LENGTH}
              onChange={(event) => setTelefono(formatPhoneInput(event.target.value))}
              placeholder="+56 9 1234 5678"
            />
          </label>
          <div className="actions">
            <button type="button" className="button secondary" onClick={() => setEditing(false)}>
              Cancelar
            </button>
            <button type="submit" className="button" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      ) : (
        <dl className="details">
          <Detail label="Fecha de nacimiento" value={detail.fecha_nacimiento && formatLongDate(detail.fecha_nacimiento)} />
          <Detail label="Teléfono" value={detail.telefono && formatPhone(detail.telefono)} />
          <Detail label="Correo" value={detail.correo} />
          <Detail label="Consentimiento de datos de salud" value={new Date(detail.consentimiento_en).toLocaleDateString('es-CL')} />
        </dl>
      )}
    </article>
  );
}

const decimal = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });

function measure(value: number | null, unit: string): string | null {
  return value === null ? null : `${decimal.format(Number(value))} ${unit}`;
}

/** Última evaluación y la variación de peso y grasa respecto de la anterior. */
function EvaluationSummary({ evaluations, staffName }: { evaluations: Evaluation[]; staffName: (id: string) => string }) {
  const [latest, previous] = evaluations;
  if (!latest) return <p className="muted">Sin evaluaciones.</p>;

  const change = (key: 'peso_kg' | 'grasa_pct', unit: string) => {
    const now = latest[key];
    const before = previous?.[key];
    if (now === null || before === null || before === undefined) return '';
    const diff = Number(now) - Number(before);
    return diff === 0 ? ' (sin cambio)' : ` (${diff > 0 ? '+' : ''}${decimal.format(diff)} ${unit})`;
  };

  return (
    <>
      <p className="muted small hint-below">
        {formatLongDate(latest.fecha)} · por {staffName(latest.evaluado_por)}
      </p>
      <dl className="details details-grid">
        <Detail label="Objetivo" value={GOAL_LABELS[latest.objetivo]} />
        <Detail label="Peso" value={measure(latest.peso_kg, 'kg') && `${measure(latest.peso_kg, 'kg')}${change('peso_kg', 'kg')}`} />
        <Detail label="Grasa corporal" value={measure(latest.grasa_pct, '%') && `${measure(latest.grasa_pct, '%')}${change('grasa_pct', '%')}`} />
        <Detail label="Zonas a cuidar" value={latest.zonas_cuidar.map((zone) => ZONE_LABELS[zone]).join(', ') || 'Ninguna'} />
        <Detail label="Disponibilidad" value={`${latest.dias_semana} días por semana${latest.horarios ? ` · ${latest.horarios}` : ''}`} />
        <Detail label="Equipo en casa" value={latest.equipo_casa.map((item) => EQUIPMENT_LABELS[item]).join(', ') || 'Sin equipo'} />
        <Detail label="Próxima evaluación" value={`Cada ${latest.horas_reevaluacion} horas entrenadas`} />
        {latest.notas && <Detail label="Notas" value={latest.notas} wide />}
      </dl>
      <History
        headers={['Fecha', 'Peso', 'Grasa corporal', 'Evaluó']}
        rows={evaluations.map((evaluation) => [
          formatShortDate(evaluation.fecha),
          measure(evaluation.peso_kg, 'kg') ?? '—',
          measure(evaluation.grasa_pct, '%') ?? '—',
          staffName(evaluation.evaluado_por),
        ])}
      />
    </>
  );
}

/** `wide`: ocupa todo el ancho en una grilla de detalles (textos largos como las notas). */
function Detail({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={wide ? 'detail-wide' : undefined}>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

/** Historial plegable: una tabla con encabezado, la fila más reciente primero. */
function History({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (rows.length < 2) return null;
  return (
    <details className="history">
      <summary className="muted small">Historial ({rows.length})</summary>
      <table className="table compact history-table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index}>
              {cells.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

interface ActionProps {
  clientId: string;
  onDone: () => void;
}

interface MembershipCardProps {
  clientId: string;
  /** Ordenadas por vencimiento, la más reciente primero. */
  memberships: Membership[];
  request?: RenewalRequest;
  /** Horarios que reservó la solicitud si pidió acompañamiento. */
  requestBlocks: CompanionBlock[];
  staffName: (id: string) => string;
  /** Admin: registra renovaciones y corrige la última membresía. */
  editable?: boolean;
  onChanged: () => void;
}

function MembershipCard({ clientId, memberships, request, requestBlocks, staffName, editable = false, onChanged }: MembershipCardProps) {
  const [correcting, setCorrecting] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [current, previous] = memberships;
  const canCorrect = editable && current !== undefined && current.forma_pago !== 'en_linea';
  const status = current && membershipStatus(current.vence);

  return (
    <article className="card">
      <div className="card-header">
        <h2>Membresía</h2>
        {editable && (
          <div className="actions">
            {canCorrect && !correcting && (
              <button type="button" className="link" onClick={() => setCorrecting(true)}>
                Corregir último pago
              </button>
            )}
            <button type="button" className="button" onClick={() => setRegistering(true)}>
              Registrar pago
            </button>
          </div>
        )}
      </div>

      {request && (
        <div className="notice notice-actions">
          <span>
            <strong className="block">Avisó por la app que va a renovar ({formatShortDate(todayInChile(new Date(request.creada_en)))})</strong>
            Plan {PLAN_LABELS[request.plan].toLowerCase()}, paga {request.medio === 'transferencia' ? 'por transferencia' : 'en el gimnasio'}
            {request.acompanamiento_trainer &&
              ` + acompañamiento con ${staffName(request.acompanamiento_trainer)}${requestBlocks.length > 0 ? ` (${describeBlocks(requestBlocks)})` : ''}`}
            .
          </span>
          {editable && (
            <button type="button" className="button" onClick={() => setRegistering(true)}>
              Registrar su pago
            </button>
          )}
        </div>
      )}

      {current && status ? (
        <>
          <p className="membership-current">
            <MembershipBadge lastDay={current.vence} />
            <span>
              Plan <strong>{PLAN_LABELS[current.plan].toLowerCase()}</strong> · {status.kind === 'vencida' ? 'venció el' : 'puede entrenar hasta el'}{' '}
              <strong>{formatLongDate(current.vence)}</strong>
            </span>
          </p>
          <h3 className="table-title">Pagos</h3>
          <table className="table compact history-table">
            <thead>
              <tr>
                <th>Fecha de pago</th>
                <th>Plan</th>
                <th>Cubre</th>
                <th>Forma de pago</th>
                <th>Monto</th>
              </tr>
            </thead>
            <tbody>
              {memberships.map((membership) => (
                <tr key={membership.id}>
                  <td>{formatShortDate(todayInChile(new Date(membership.registrado_en)))}</td>
                  <td>{PLAN_LABELS[membership.plan]}</td>
                  <td>
                    {formatShortDate(membership.inicio)} – {formatShortDate(membership.vence)}
                  </td>
                  <td>{membership.forma_pago ? PAYMENT_METHOD_LABELS[membership.forma_pago] : '—'}</td>
                  <td>{money.format(membership.monto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="muted">Sin membresía registrada.</p>
      )}

      {correcting && current && (
        <CorrectMembershipForm
          membership={current}
          previousLastDay={previous?.vence}
          onCancel={() => setCorrecting(false)}
          onDone={() => {
            setCorrecting(false);
            onChanged();
          }}
        />
      )}
      {registering && (
        <RegisterPaymentDialog
          clientId={clientId}
          lastDay={current?.vence ?? null}
          request={request}
          companion={
            request?.acompanamiento_trainer && requestBlocks.length > 0
              ? { trainer: staffName(request.acompanamiento_trainer), slots: describeBlocks(requestBlocks) }
              : undefined
          }
          onClose={() => setRegistering(false)}
          onDone={() => {
            setRegistering(false);
            onChanged();
          }}
        />
      )}
    </article>
  );
}

/** «AAAA-MM-DD» del día siguiente. */
function nextDay(isoDate: string): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** Corrige la última membresía (plan, inicio, monto o forma de pago); el vencimiento se recalcula. */
function CorrectMembershipForm({
  membership,
  previousLastDay,
  onCancel,
  onDone,
}: {
  membership: Membership;
  previousLastDay?: string;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [plan, setPlan] = useState(membership.plan);
  const [inicio, setInicio] = useState(membership.inicio);
  const [monto, setMonto] = useState(String(membership.monto));
  const [formaPago, setFormaPago] = useState<PaymentMethod>(membership.forma_pago ?? 'efectivo');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('corregir_membresia', {
      p_membresia: membership.id,
      p_plan: plan,
      p_inicio: inicio,
      p_monto: Number(monto),
      p_forma_pago: formaPago,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Membresía corregida.');
    onDone();
  };

  return (
    <form className="form-card" onSubmit={(event) => void submit(event)}>
      <h3>Corregir membresía</h3>
      <div className="grid-2">
        <label className="field">
          <span>Plan</span>
          <select value={plan} onChange={(event) => setPlan(event.target.value as MembershipPlan)}>
            {PLANS.map((value) => (
              <option key={value} value={value}>
                {PLAN_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Inicio</span>
          <input type="date" value={inicio} min={previousLastDay && nextDay(previousLastDay)} onChange={(event) => setInicio(event.target.value)} required />
        </label>
        <label className="field">
          <span>Monto (CLP)</span>
          <input type="number" min={0} step={1} value={monto} onChange={(event) => setMonto(event.target.value)} required />
        </label>
        <label className="field">
          <span>Forma de pago</span>
          <select value={formaPago} onChange={(event) => setFormaPago(event.target.value as PaymentMethod)}>
            {MANUAL_PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">El vencimiento se recalcula según el plan y el inicio.</p>
      <div className="actions">
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

interface RegisterPaymentDialogProps extends ActionProps {
  /** Último día vigente; si aún no vence, la renovación se suma a continuación. */
  lastDay: string | null;
  request?: RenewalRequest;
  /** Acompañamiento que pidió desde la app, con sus horarios aún reservados. */
  companion?: { trainer: string; slots: string };
  onClose: () => void;
}

/**
 * El cliente pagó en el gimnasio o por transferencia y el admin lo registra para extender su plan.
 * Si avisó desde la app, parte con lo que pidió. (Los pagos en línea se anotan solos.)
 */
function RegisterPaymentDialog({ clientId, lastDay, request, companion, onClose, onDone }: RegisterPaymentDialogProps) {
  const [plan, setPlan] = useState<MembershipPlan>(request?.plan ?? 'mensual');
  const [formaPago, setFormaPago] = useState<PaymentMethod>(request?.medio === 'transferencia' ? 'transferencia' : 'efectivo');
  const [monto, setMonto] = useState('');
  const [includeCompanion, setIncludeCompanion] = useState(companion !== undefined);
  const [companionAmount, setCompanionAmount] = useState('');
  const [sending, setSending] = useState(false);
  const prices = usePlanPrices();
  const price = prices[plan];
  const companionPrice = useCompanionPrice();
  const toast = useToast();

  // Los montos parten con los precios vigentes; se pueden ajustar (p. ej. un descuento).
  useEffect(() => {
    if (price !== undefined) setMonto(String(price));
  }, [price]);
  useEffect(() => {
    if (companionPrice !== undefined) setCompanionAmount(String(companionPrice));
  }, [companionPrice]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    const { error } = await supabase.rpc('renovar_membresia', {
      p_cliente: clientId,
      p_plan: plan,
      p_monto: Number(monto),
      p_forma_pago: formaPago,
      p_monto_acompanamiento: includeCompanion ? Number(companionAmount) : null,
    });
    setSending(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Pago registrado. El plan quedó renovado.');
    onDone();
  };

  const newLastDay = planLastDay(plan, renewalStart(lastDay));
  const total = Number(monto || 0) + (includeCompanion ? Number(companionAmount || 0) : 0);

  return (
    <Dialog
      title="Registrar pago"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="register-payment" className="button" disabled={sending}>
            {sending ? 'Guardando…' : `Registrar pago de ${money.format(total)}`}
          </button>
        </>
      }
    >
      <form id="register-payment" className="form-card" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span>Plan</span>
          <select value={plan} onChange={(event) => setPlan(event.target.value as MembershipPlan)}>
            {PLANS.map((value) => (
              <option key={value} value={value}>
                {PLAN_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Monto (CLP)</span>
            <input type="number" min={0} step={1} value={monto} onChange={(event) => setMonto(event.target.value)} required />
          </label>
          <label className="field">
            <span>Cómo pagó</span>
            <select value={formaPago} onChange={(event) => setFormaPago(event.target.value as PaymentMethod)}>
              {MANUAL_PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {companion && (
          <>
            <label className="checkbox">
              <input type="checkbox" checked={includeCompanion} onChange={(event) => setIncludeCompanion(event.target.checked)} />
              <span>
                Acompañamiento con {companion.trainer} ({companion.slots})
              </span>
            </label>
            {includeCompanion && (
              <label className="field">
                <span>Monto acompañamiento (CLP)</span>
                <input type="number" min={0} step={1} value={companionAmount} onChange={(event) => setCompanionAmount(event.target.value)} required />
              </label>
            )}
          </>
        )}
        <p className="notice">
          Podrá entrenar hasta el <strong>{formatLongDate(newLastDay)}</strong>.
        </p>
      </form>
    </Dialog>
  );
}

function ReassignForm({ clientId, trainers, currentId, onDone }: ActionProps & { trainers: StaffMember[]; currentId?: string }) {
  const [trainerId, setTrainerId] = useState(currentId ?? '');
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { error } = await supabase.rpc('reasignar_trainer', { p_cliente: clientId, p_trainer: trainerId });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Trainer cambiado.');
    onDone();
  };

  return (
    <form className="inline-form" onSubmit={(event) => void submit(event)}>
      <h3>Cambiar trainer</h3>
      <select value={trainerId} onChange={(event) => setTrainerId(event.target.value)} aria-label="Trainer" required>
        <option value="" disabled>
          Elige un trainer
        </option>
        {trainers.map((trainer) => (
          <option key={trainer.id} value={trainer.id}>
            {trainer.nombre}
          </option>
        ))}
      </select>
      <button type="submit" className="button secondary" disabled={!trainerId || trainerId === currentId}>
        Cambiar
      </button>
      <p className="muted small">El nuevo trainer ve todo el historial del cliente.</p>
    </form>
  );
}
