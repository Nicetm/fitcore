import { ZONE_LABELS, type Zone } from '@fitcore/shared/catalog';
import { normalizeEmail } from '@fitcore/shared/email';
import { formatLongDate, formatShortDate, membershipStatus, todayInChile } from '@fitcore/shared/membership';
import { money, PAYMENT_METHOD_LABELS } from '@fitcore/shared/payments';
import { formatPhone, formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { GOAL_LABELS, PLACE_LABELS, type PlanPlace } from '@fitcore/shared/plan';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { DataTable, type Column } from '../components/DataTable';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { StatusMessage } from '../components/StatusMessage';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { TrainingHistory } from '../components/TrainingHistory';
import { describeBlocks } from '../lib/companion';
import { useNotices } from '../lib/notices';
import { SALE_SELECT } from '../lib/pos';
import { describeLoad } from '../lib/training';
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
  Sale,
  StaffMember,
  TrainingSession,
} from '../lib/types';

const PLACES: PlanPlace[] = ['gimnasio', 'casa'];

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
  /** Todo lo que ha pagado (planes, acompañamiento, productos). El trainer no las ve. */
  sales: Sale[];
  /** Salud y entrenamiento: solo los carga el trainer (el admin lleva la parte comercial). */
  health?: HealthData;
}

interface HealthData {
  activity?: Activity;
  evaluations: Evaluation[];
  plans: PlanSummary[];
  zoneNotices: ZoneNotice[];
  /** Entrenamientos con «No llegué» que el trainer aún no revisa. */
  missedSessions: MissedSession[];
}

type MissedSession = Pick<TrainingSession, 'id' | 'rutina' | 'lugar' | 'iniciada_en' | 'ejercicios'>;

/** Aviso del cliente desde la app: una zona a cuidar ya no le molesta. */
interface ZoneNotice {
  id: number;
  zona: Zone;
  creado_en: string;
}

async function loadHealth(id: string): Promise<HealthData> {
  const [evaluations, plans, zoneNotices, activity, missed] = await Promise.all([
    supabase.from('evaluaciones').select('*').eq('cliente_id', id).order('fecha', { ascending: false }).order('id', { ascending: false }).returns<Evaluation[]>(),
    supabase.from('planes').select('lugar, actualizado_en, rutinas(id)').eq('cliente_id', id).returns<PlanSummary[]>(),
    supabase.from('avisos_zona').select('id, zona, creado_en').eq('cliente_id', id).eq('estado', 'pendiente').order('creado_en').returns<ZoneNotice[]>(),
    supabase.from('vista_actividad').select('*').eq('cliente_id', id).maybeSingle<Activity>(),
    supabase
      .from('sesiones_entrenamiento')
      .select('id, rutina, lugar, iniciada_en, ejercicios')
      .eq('cliente_id', id)
      .is('no_llego_revisado_en', null)
      // `ejercicios` es jsonb: el filtro va como JSON (un arreglo de JS se enviaría como arreglo de Postgres).
      .filter('ejercicios', 'cs', JSON.stringify([{ esfuerzo: 'missed' }]))
      .order('iniciada_en')
      .returns<MissedSession[]>(),
  ]);
  const failed = [evaluations, plans, zoneNotices, activity, missed].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    activity: activity.data ?? undefined,
    evaluations: evaluations.data ?? [],
    plans: plans.data ?? [],
    zoneNotices: zoneNotices.data ?? [],
    missedSessions: missed.data ?? [],
  };
}

async function loadClient(id: string, withHealth: boolean): Promise<ClientData> {
  const [profile, detail, memberships, assignments, companionships, staff, request, blocks, sales, health] = await Promise.all([
    supabase.from('perfiles').select('nombre, activo').eq('id', id).single<{ nombre: string; activo: boolean }>(),
    supabase.from('clientes').select('id, rut, fecha_nacimiento, telefono, correo, consentimiento_en').eq('id', id).single<ClientDetail>(),
    supabase
      .from('membresias')
      .select('id, plan_nombre, inicio, vence, monto, forma_pago, registrado_en')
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
      .select('id, cliente_id, planes_venta(nombre), medio, creada_en, acompanamiento_trainer')
      .eq('cliente_id', id)
      .is('atendida_en', null)
      .maybeSingle<RenewalRequest>(),
    supabase
      .from('bloques_acompanamiento')
      .select('cliente_id, trainer_id, dia, hora, inicio, termino, acompanamiento_id, solicitud_id')
      .eq('cliente_id', id)
      .returns<CompanionBlock[]>(),
    supabase.from('ventas').select(SALE_SELECT).eq('cliente_id', id).order('creada_en', { ascending: false }).returns<Sale[]>(),
    withHealth ? loadHealth(id) : undefined,
  ]);
  const failed = [profile, detail, memberships, assignments, companionships, staff, request, blocks, sales].find((result) => result.error);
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
    sales: sales.data ?? [],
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
      const result = await invoke<{ claveTemporal: string }>('restablecer-clave', { personaId: id });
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

  const reviewMissed = async (sessionId: string) => {
    const { error: reviewError } = await supabase.rpc('revisar_no_llego', { p_sesion: sessionId });
    if (reviewError) {
      toast.error(errorMessage(reviewError));
      return;
    }
    reload();
  };

  if (!data) return <StatusMessage text={loadFailed ? 'No se pudo cargar el cliente.' : 'Cargando…'} />;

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
            {profile.rol !== 'recepcion' && (
              <button type="button" className="button secondary" onClick={() => setConfirmingReset(true)}>
                Restablecer clave
              </button>
            )}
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
            {formatShortDate(todayInChile(new Date(notice.creado_en)))}). Si lo apruebas, deja de ser zona a cuidar.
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

      {data.health?.missedSessions.map((session) => (
        <div key={session.id} className="notice notice-actions">
          <div>
            <strong className="block">
              No llegó a lo programado · {session.rutina} en {PLACE_LABELS[session.lugar].toLowerCase()} ·{' '}
              {formatShortDate(todayInChile(new Date(session.iniciada_en)))}
            </strong>
            <div className="missed-list">
              {session.ejercicios
                .filter((exercise) => exercise.esfuerzo === 'missed')
                .map((exercise) => (
                  <div key={exercise.nombre} className="missed-exercise">
                    <strong className="block">{exercise.nombre}</strong>
                    {exercise.programado && (
                      <span className="block">
                        Programado: {exercise.series.length} series de {describeLoad(exercise.medida, exercise.programado)}
                      </span>
                    )}
                    {exercise.series.length > 0 && (
                      <>
                        <span className="block">Hizo:</span>
                        <ul>
                          {exercise.series.map((set, index) => (
                            <li key={index}>
                              Serie {index + 1}: {describeLoad(exercise.medida, set)}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {exercise.proxima && <span className="block">Próxima vez: {describeLoad(exercise.medida, exercise.proxima)}</span>}
                  </div>
                ))}
            </div>
            <span className="small">Si hace falta otro ajuste, cámbialo en el plan.</span>
          </div>
          <div className="actions">
            <Link to={`/clientes/${id}/plan/${session.lugar}`} className="button secondary">
              Ajustar plan
            </Link>
            <button type="button" className="button" onClick={() => void reviewMissed(session.id)}>
              Revisado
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

              <TrainingHistory clientId={id} activity={data.health.activity} />
            </>
          ) : (
            <>
              <MembershipCard
                clientId={id}
                memberships={data.memberships}
                request={data.request}
                requestBlocks={requestBlocks}
                staffName={staffName}
                sales={data.sales}
                canSell={profile.rol === 'recepcion'}
                lastPaymentOnly={profile.rol === 'recepcion'}
                canConfirmTransfers={isAdmin}
                onChanged={reload}
              />
              {/* Datos personales: los corrige recepción (y el trainer en su vista). El admin lleva lo comercial y no los ve. */}
              {profile.rol === 'recepcion' && <ClientDataCard name={data.nombre} detail={data.detail} editable onSaved={reload} />}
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
              sales={data.sales}
              onChanged={reload}
            />
          )}

          {/* Un solo lugar para el trainer: quién le arma el plan y si lo acompaña en el gimnasio. */}
          <article className="card">
            <h2>Coach</h2>
            <dl className="details">
              <Detail label="Coach · le arma el plan en la app" value={currentAssignment ? staffName(currentAssignment.trainer_id) : 'Sin coach asignado'} />
              <div>
                <dt>Acompañamiento en el gimnasio</dt>
                <dd>
                  {companionship && companionship.termino >= todayInChile() ? (
                    <span className="membership-current">
                      <span className="badge ok">{companionship.inicio > todayInChile() ? 'Pagado, por empezar' : 'Vigente'}</span>
                      <span>
                        Hasta el {formatShortDate(companionship.termino)}
                        {companionship.trainer_id !== currentAssignment?.trainer_id && ` con ${staffName(companionship.trainer_id)}`}
                        {companionship.tipo === 'incluido' && ' · incluido con el alta'}
                      </span>
                    </span>
                  ) : (
                    <span className="muted">
                      Sin acompañamiento vigente
                      {companionship && ` · el último terminó el ${formatShortDate(companionship.termino)}`}
                    </span>
                  )}
                </dd>
              </div>
              {companionship && companionship.termino >= todayInChile() && companionBlocks(companionship.id).length > 0 && (
                <Detail label="Horarios en el gimnasio" value={describeBlocks(companionBlocks(companionship.id))} />
              )}
            </dl>
            <History
              title="Historial de coaches"
              rows={data.assignments}
              columns={[
                { key: 'desde', header: 'Desde', sortValue: (assignment) => assignment.desde, render: (assignment) => formatShortDate(assignment.desde) },
                {
                  key: 'hasta',
                  header: 'Hasta',
                  sortValue: (assignment) => assignment.hasta,
                  render: (assignment) => (assignment.hasta ? formatShortDate(assignment.hasta) : 'Actual'),
                },
                {
                  key: 'trainer',
                  header: 'Coach',
                  sortValue: (assignment) => staffName(assignment.trainer_id),
                  render: (assignment) => staffName(assignment.trainer_id),
                },
              ]}
            />
            <History
              title="Historial de acompañamiento"
              rows={data.companionships}
              columns={[
                {
                  key: 'periodo',
                  header: 'Período',
                  sortValue: (item) => item.inicio,
                  render: (item) => `${formatShortDate(item.inicio)} – ${formatShortDate(item.termino)}`,
                },
                { key: 'trainer', header: 'Coach', sortValue: (item) => staffName(item.trainer_id), render: (item) => staffName(item.trainer_id) },
                { key: 'pago', header: 'Pago', sortValue: (item) => item.monto, render: (item) => (item.monto === null ? 'Incluido' : money.format(item.monto)) },
              ]}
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

          {data.health && <ClientDataCard name={data.nombre} detail={data.detail} editable onSaved={reload} />}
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
                    ? `${plan.rutinas.length} ${plan.rutinas.length === 1 ? 'rutina' : 'rutinas'} · actualizado el ${formatShortDate(todayInChile(new Date(plan.actualizado_en)))}`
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
function ClientDataCard({ name, detail, editable, onSaved }: { name: string; detail: ClientDetail; editable: boolean; onSaved: () => void }) {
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
        {editable && !editing && <IconButton icon="edit" label="Editar datos" onClick={() => setEditing(true)} />}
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
        <dl className="details details-grid">
          <Detail label="Fecha de nacimiento" value={detail.fecha_nacimiento && formatLongDate(detail.fecha_nacimiento)} />
          <Detail label="Teléfono" value={detail.telefono && formatPhone(detail.telefono)} />
          <Detail label="Correo" value={detail.correo} />
          <Detail label="Autorizó el uso de sus datos de salud" value={`El ${formatShortDate(todayInChile(new Date(detail.consentimiento_en)))}`} />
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
        <Detail label="Próxima evaluación" value={`Cada ${latest.horas_reevaluacion} horas entrenadas`} />
        {latest.notas && <Detail label={`Observaciones de ${staffName(latest.evaluado_por)} en la evaluación`} value={latest.notas} wide />}
      </dl>
      <History
        rows={evaluations}
        columns={[
          { key: 'fecha', header: 'Fecha', sortValue: (evaluation) => evaluation.fecha, render: (evaluation) => formatShortDate(evaluation.fecha) },
          { key: 'peso', header: 'Peso', sortValue: (evaluation) => evaluation.peso_kg, render: (evaluation) => measure(evaluation.peso_kg, 'kg') ?? '—' },
          {
            key: 'grasa',
            header: 'Grasa corporal',
            sortValue: (evaluation) => evaluation.grasa_pct,
            render: (evaluation) => measure(evaluation.grasa_pct, '%') ?? '—',
          },
          { key: 'evaluo', header: 'Evaluó', sortValue: (evaluation) => staffName(evaluation.evaluado_por), render: (evaluation) => staffName(evaluation.evaluado_por) },
        ]}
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

/** Historial plegable: una tabla con encabezado, ordenada por la primera columna, lo más reciente primero. */
function History<T extends { id: number }>({ columns, rows, title = 'Historial' }: { columns: Column<T>[]; rows: T[]; title?: string }) {
  if (rows.length < 2) return null;
  return (
    <details className="history">
      <summary className="muted small">
        {title} ({rows.length})
      </summary>
      <DataTable
        className="table compact history-table"
        rows={rows}
        rowKey={(row) => row.id}
        columns={columns}
        initialSort={{ column: columns[0].key, direction: 'desc' }}
      />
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
  /** Todo lo que ha pagado; vacío para el trainer, que no ve ventas. */
  sales: Sale[];
  /** Recepción: la renovación se cobra en la caja. */
  canSell?: boolean;
  /** Recepción ve el último pago para atender; el historial de ingresos es del admin. */
  lastPaymentOnly?: boolean;
  /** Admin: confirma las transferencias que el cliente avisó desde la app. */
  canConfirmTransfers?: boolean;
  onChanged: () => void;
}

const paymentMethods = (sale: Sale) => sale.venta_pagos.map((payment) => PAYMENT_METHOD_LABELS[payment.forma]).join(' + ');

/** Hasta cuándo puede entrenar y lo que ha pagado. Se cobra solo en la caja, así hay un único camino. */
function MembershipCard({
  clientId,
  memberships,
  request,
  requestBlocks,
  staffName,
  sales,
  canSell = false,
  lastPaymentOnly = false,
  canConfirmTransfers = false,
  onChanged,
}: MembershipCardProps) {
  const [current] = memberships;
  const payments = lastPaymentOnly ? sales.filter((sale) => sale.anulada_en === null).slice(0, 1) : sales;
  const status = current && membershipStatus(current.vence);
  const sellLink = `/caja?cliente=${clientId}`;
  /** El aviso «viene a pagar» ya trae el botón a la caja (con la solicitud cargada): no se repite en el encabezado. */
  const requestSoldAtGym = canSell && request?.medio === 'en_gimnasio';
  const toast = useToast();
  const [reviewing, setReviewing] = useState<'confirmar' | 'rechazar'>();

  const reviewTransfer = async (action: 'confirmar' | 'rechazar') => {
    setReviewing(action);
    const { error } = await supabase.rpc(action === 'confirmar' ? 'confirmar_transferencia' : 'rechazar_transferencia', { p_cliente: clientId });
    setReviewing(undefined);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(action === 'confirmar' ? 'Transferencia confirmada: el plan quedó renovado.' : 'Aviso descartado y horarios liberados.');
    onChanged();
  };

  return (
    <article className="card">
      <div className="card-header">
        <h2>Membresía</h2>
        {canSell && !requestSoldAtGym && (
          <Link to={sellLink} className="button secondary with-icon" title="Abre la caja con este cliente para venderle un plan, acompañamiento con coach o productos">
            <Icon name="cash" />
            Atender en la caja
          </Link>
        )}
      </div>

      {request && (
        <div className="notice notice-actions">
          <span>
            <strong className="block">
              {request.medio === 'transferencia' ? 'Avisó por la app que transfirió' : 'Avisó por la app que viene a pagar'} (
              {formatShortDate(todayInChile(new Date(request.creada_en)))})
            </strong>
            Plan {request.planes_venta.nombre}
            {request.acompanamiento_trainer &&
              ` + acompañamiento con ${staffName(request.acompanamiento_trainer)}${requestBlocks.length > 0 ? ` (${describeBlocks(requestBlocks)})` : ''}`}
            .{request.medio === 'transferencia' && ' Revisa que la plata haya llegado a la cuenta.'}
            {request.medio === 'en_gimnasio' && !canSell && ' Recepción lo atiende en la caja cuando llegue.'}
          </span>
          {request.medio === 'transferencia' && canConfirmTransfers ? (
            <div className="actions">
              <button type="button" className="button secondary" disabled={reviewing !== undefined} onClick={() => void reviewTransfer('rechazar')}>
                No llegó
              </button>
              <button type="button" className="button with-icon" disabled={reviewing !== undefined} onClick={() => void reviewTransfer('confirmar')}>
                <Icon name="check" />
                {reviewing === 'confirmar' ? 'Confirmando…' : 'Llegó, confirmar'}
              </button>
            </div>
          ) : (
            requestSoldAtGym && (
              <Link to={sellLink} className="button with-icon">
                <Icon name="cash" />
                Atender en la caja
              </Link>
            )
          )}
        </div>
      )}

      {current && status ? (
        <>
          <p className="membership-current">
            <MembershipBadge lastDay={current.vence} />
            <span>
              Plan <strong>{current.plan_nombre}</strong> · {status.kind === 'vencida' ? 'venció el' : 'puede entrenar hasta el'}{' '}
              <strong>{formatLongDate(current.vence)}</strong>
            </span>
          </p>
          {payments.length > 0 && (
            <>
              <h3 className="table-title">{lastPaymentOnly ? 'Último pago' : 'Pagos'}</h3>
              <DataTable
                className="table compact history-table"
                rows={payments}
                rowKey={(sale) => sale.id}
                initialSort={{ column: 'fecha', direction: 'desc' }}
                rowClassName={(sale) => (sale.anulada_en ? 'is-cancelled' : undefined)}
                columns={[
                  {
                    key: 'fecha',
                    header: 'Fecha',
                    className: 'nowrap',
                    sortValue: (sale) => sale.creada_en,
                    render: (sale) => formatShortDate(todayInChile(new Date(sale.creada_en))),
                  },
                  {
                    key: 'detalle',
                    header: 'Qué pagó',
                    render: (sale) => (
                      <>
                        {sale.venta_items.map((item, index) => (
                          <span key={index} className="block">
                            {item.cantidad > 1 ? `${item.cantidad} × ` : ''}
                            {item.descripcion}
                          </span>
                        ))}
                        {sale.anulada_en && <span className="block error">Anulada: {sale.motivo_anulacion}</span>}
                      </>
                    ),
                  },
                  { key: 'forma', header: 'Forma de pago', sortValue: paymentMethods, render: paymentMethods },
                  { key: 'total', header: 'Total', sortValue: (sale) => sale.total, render: (sale) => money.format(sale.total) },
                ]}
              />
            </>
          )}
        </>
      ) : (
        <p className="muted">Sin membresía registrada.</p>
      )}
    </article>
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
    toast.success('Coach cambiado.');
    onDone();
  };

  return (
    <form className="inline-form" onSubmit={(event) => void submit(event)}>
      <h3>Cambiar coach</h3>
      <select value={trainerId} onChange={(event) => setTrainerId(event.target.value)} aria-label="Coach" required>
        <option value="" disabled>
          Elige un coach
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
      <p className="muted small">El nuevo coach ve todo el historial del cliente.</p>
    </form>
  );
}
