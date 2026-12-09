import { formatLongDate, PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { formatRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { MembershipBadge } from '../components/MembershipBadge';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import type { Assignment, ClientDetail, Companionship, Membership, StaffMember } from '../lib/types';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];
const money = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });

interface ClientData {
  nombre: string;
  detail: ClientDetail;
  memberships: Membership[];
  assignments: Assignment[];
  companionships: Companionship[];
  staff: StaffMember[];
}

async function loadClient(id: string): Promise<ClientData> {
  const [profile, detail, memberships, assignments, companionships, staff] = await Promise.all([
    supabase.from('perfiles').select('nombre').eq('id', id).single<{ nombre: string }>(),
    supabase.from('clientes').select('id, rut, fecha_nacimiento, telefono, correo, consentimiento_en').eq('id', id).single<ClientDetail>(),
    supabase.from('membresias').select('id, plan, inicio, vence, monto, registrado_en').eq('cliente_id', id).order('vence', { ascending: false }).returns<Membership[]>(),
    supabase.from('asignaciones').select('id, trainer_id, desde, hasta').eq('cliente_id', id).order('desde', { ascending: false }).returns<Assignment[]>(),
    supabase.from('acompanamientos').select('id, tipo, inicio, termino, monto').eq('cliente_id', id).order('termino', { ascending: false }).returns<Companionship[]>(),
    supabase.from('perfiles').select('id, nombre, rol, activo').in('rol', ['admin', 'trainer']).returns<StaffMember[]>(),
  ]);
  const failed = [profile, detail, memberships, assignments, companionships, staff].find((result) => result.error);
  if (failed?.error) throw failed.error;
  return {
    nombre: profile.data!.nombre,
    detail: detail.data!,
    memberships: memberships.data ?? [],
    assignments: assignments.data ?? [],
    companionships: companionships.data ?? [],
    staff: staff.data ?? [],
  };
}

export function ClientPage() {
  const { id = '' } = useParams();
  const profile = useProfile();
  const [data, setData] = useState<ClientData>();
  const [error, setError] = useState<string | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState<string>();

  const reload = useCallback(() => {
    loadClient(id).then(setData, (caught: unknown) => setError(errorMessage(caught)));
  }, [id]);

  useEffect(reload, [reload]);

  const resetPassword = async () => {
    if (!window.confirm('¿Generar una clave temporal nueva? La clave actual del cliente deja de funcionar.')) return;
    try {
      const result = await invoke<{ claveTemporal: string }>('restablecer-clave', { clienteId: id });
      setTemporaryPassword(result.claveTemporal);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  if (error && !data) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Cargando…</p>;

  const staffName = (staffId: string) => data.staff.find((member) => member.id === staffId)?.nombre ?? '—';
  const current = data.memberships[0];
  const currentAssignment = data.assignments.find((assignment) => assignment.hasta === null);
  const isAdmin = profile.rol === 'admin';

  return (
    <section>
      <header className="page-header">
        <div>
          <Link to="/clientes" className="muted small">
            ‹ Clientes
          </Link>
          <h1>{data.nombre}</h1>
          <p className="muted small">RUT {formatRut(data.detail.rut)}</p>
        </div>
        <button type="button" className="button secondary" onClick={() => void resetPassword()}>
          Restablecer clave
        </button>
      </header>
      {error && <p className="error">{error}</p>}

      <div className="grid-2">
        <article className="card">
          <h2>Membresía</h2>
          {current ? (
            <>
              <p>
                <MembershipBadge lastDay={current.vence} /> {PLAN_LABELS[current.plan]} · vigente hasta el {formatLongDate(current.vence)}
              </p>
              <History
                rows={data.memberships.map((membership) => [
                  PLAN_LABELS[membership.plan],
                  `${formatLongDate(membership.inicio)} – ${formatLongDate(membership.vence)}`,
                  money.format(membership.monto),
                ])}
              />
            </>
          ) : (
            <p className="muted">Sin membresía registrada.</p>
          )}
          {isAdmin && <RenewForm clientId={id} onDone={reload} onError={setError} />}
        </article>

        <article className="card">
          <h2>Personal trainer</h2>
          <p>{currentAssignment ? <strong>{staffName(currentAssignment.trainer_id)}</strong> : <span className="muted">Sin trainer asignado</span>}</p>
          <History
            rows={data.assignments.map((assignment) => [
              staffName(assignment.trainer_id),
              `${formatLongDate(assignment.desde)} – ${assignment.hasta ? formatLongDate(assignment.hasta) : 'hoy'}`,
            ])}
          />
          {isAdmin && (
            <ReassignForm
              clientId={id}
              trainers={data.staff.filter((member) => member.rol === 'trainer' && member.activo)}
              currentId={currentAssignment?.trainer_id}
              onDone={reload}
              onError={setError}
            />
          )}

          <h3>Acompañamiento personal</h3>
          {data.companionships.length === 0 ? (
            <p className="muted">Sin acompañamiento.</p>
          ) : (
            <History
              rows={data.companionships.map((item) => [
                item.tipo === 'incluido' ? 'Incluido (1er mes)' : 'Pagado',
                `${formatLongDate(item.inicio)} – ${formatLongDate(item.termino)}`,
                item.monto === null ? '' : money.format(item.monto),
              ])}
            />
          )}
        </article>

        <article className="card">
          <h2>Contacto</h2>
          <dl className="details">
            <Detail label="Fecha de nacimiento" value={data.detail.fecha_nacimiento && formatLongDate(data.detail.fecha_nacimiento)} />
            <Detail label="Teléfono" value={data.detail.telefono} />
            <Detail label="Correo" value={data.detail.correo} />
            <Detail label="Consentimiento de datos de salud" value={new Date(data.detail.consentimiento_en).toLocaleDateString('es-CL')} />
          </dl>
        </article>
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

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

function History({ rows }: { rows: string[][] }) {
  if (rows.length < 2) return null;
  return (
    <details className="history">
      <summary className="muted small">Historial ({rows.length})</summary>
      <table className="table compact">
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
  onError: (message: string) => void;
}

function RenewForm({ clientId, onDone, onError }: ActionProps) {
  const [plan, setPlan] = useState<MembershipPlan>('mensual');
  const [monto, setMonto] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    const { error } = await supabase.rpc('renovar_membresia', { p_cliente: clientId, p_plan: plan, p_monto: Number(monto) });
    setSending(false);
    if (error) {
      onError(errorMessage(error));
      return;
    }
    setMonto('');
    onDone();
  };

  return (
    <form className="inline-form" onSubmit={(event) => void submit(event)}>
      <h3>Registrar renovación</h3>
      <select value={plan} onChange={(event) => setPlan(event.target.value as MembershipPlan)} aria-label="Plan">
        {PLANS.map((value) => (
          <option key={value} value={value}>
            {PLAN_LABELS[value]}
          </option>
        ))}
      </select>
      <input type="number" min={0} step={1} placeholder="Monto (CLP)" value={monto} onChange={(event) => setMonto(event.target.value)} required aria-label="Monto" />
      <button type="submit" className="button" disabled={sending}>
        Renovar
      </button>
      <p className="muted small">Si aún está vigente, la renovación parte el día siguiente al vencimiento actual.</p>
    </form>
  );
}

function ReassignForm({ clientId, trainers, currentId, onDone, onError }: ActionProps & { trainers: StaffMember[]; currentId?: string }) {
  const [trainerId, setTrainerId] = useState(currentId ?? '');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { error } = await supabase.rpc('reasignar_trainer', { p_cliente: clientId, p_trainer: trainerId });
    if (error) {
      onError(errorMessage(error));
      return;
    }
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
