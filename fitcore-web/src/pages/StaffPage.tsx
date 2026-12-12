import { formatPhone, formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTable } from '../components/DataTable';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { IconButton } from '../components/IconButton';
import { PageHeader } from '../components/PageHeader';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { ROLE_LABELS, type Role, type StaffMember } from '../lib/types';

type StaffRole = Exclude<Role, 'cliente'>;

const STAFF_ROLES: StaffRole[] = ['trainer', 'recepcion', 'admin'];

/** Persona del personal con lo que el admin necesita para gestionarla. */
interface StaffRow extends StaffMember {
  /** WhatsApp: los alumnos de un trainer le escriben a este número desde la app. */
  telefono: string | null;
  /** Su usuario para entrar a la web. */
  correo: string | null;
  /** Solo trainers: alumnos asignados y bloques de acompañamiento publicados por semana. */
  alumnos: number;
  horasPublicadas: number;
}

interface TemporaryAccess {
  title: string;
  login: string;
  password: string;
  note: string;
}

const countBy = (ids: string[]) => ids.reduce((counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1), new Map<string, number>());

async function loadStaff(): Promise<StaffRow[]> {
  const [people, emails, assignments, availability] = await Promise.all([
    supabase.from('perfiles').select('id, nombre, rol, activo, telefono').in('rol', STAFF_ROLES).returns<(StaffMember & { telefono: string | null })[]>(),
    // Sin tipos generados de la base de datos: se declara la forma de las filas.
    supabase.rpc('correos_personal') as PromiseLike<{ data: { id: string; correo: string }[] | null; error: Error | null }>,
    supabase.from('asignaciones').select('trainer_id').is('hasta', null).returns<{ trainer_id: string }[]>(),
    supabase.from('disponibilidad_trainer').select('trainer_id').returns<{ trainer_id: string }[]>(),
  ]);
  const failed = people.error ?? emails.error ?? assignments.error ?? availability.error;
  if (failed) throw failed;
  const correos = new Map((emails.data ?? []).map((row) => [row.id, row.correo]));
  const students = countBy((assignments.data ?? []).map((row) => row.trainer_id));
  const hours = countBy((availability.data ?? []).map((row) => row.trainer_id));
  return (people.data ?? []).map((person) => ({
    ...person,
    correo: correos.get(person.id) ?? null,
    alumnos: students.get(person.id) ?? 0,
    horasPublicadas: hours.get(person.id) ?? 0,
  }));
}

/** Personal del gimnasio (solo administradores): alta, edición, clave temporal y activar o desactivar. */
export function StaffPage() {
  const [staff, setStaff] = useState<StaffRow[]>();
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState<StaffRole>('trainer');
  const [sending, setSending] = useState(false);
  const [access, setAccess] = useState<TemporaryAccess>();
  const [editing, setEditing] = useState<StaffRow>();
  /** Persona a la que se pide activar o desactivar, a la espera de confirmación. */
  const [changingStatus, setChangingStatus] = useState<StaffRow>();
  const [resetting, setResetting] = useState<StaffRow>();
  const profile = useProfile();
  const toast = useToast();

  const reload = useCallback(() => {
    loadStaff().then(setStaff, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  useEffect(reload, [reload]);

  const changeStatus = async (member: StaffRow) => {
    setChangingStatus(undefined);
    const { error } = await supabase.rpc('cambiar_estado_persona', { p_persona: member.id, p_activo: !member.activo });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(member.activo ? `${member.nombre} ya no puede entrar a la web.` : `${member.nombre} puede volver a entrar.`);
    reload();
  };

  const resetPassword = async (member: StaffRow) => {
    setResetting(undefined);
    try {
      const result = await invoke<{ claveTemporal: string }>('restablecer-clave', { personaId: member.id });
      setAccess({
        title: 'Clave restablecida',
        login: member.correo ?? member.nombre,
        password: result.claveTemporal,
        note: 'Entra a esta web con su correo y esta clave, y crea una propia al ingresar. La clave anterior ya no sirve.',
      });
    } catch (caught) {
      toast.error(errorMessage(caught));
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      const result = await invoke<{ correo: string; claveTemporal: string }>('crear-personal', { nombre, correo, rol });
      setAccess({
        title: 'Cuenta creada',
        login: result.correo,
        password: result.claveTemporal,
        note: 'Entra a esta web con su correo y esta clave, y crea una propia al primer ingreso.',
      });
      setNombre('');
      setCorreo('');
      reload();
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <PageHeader title="Personal" subtitle="Quienes trabajan en el gimnasio: administración, recepción (caja) y personal trainers." />

      <form className="card inline-form" onSubmit={(event) => void submit(event)}>
        <h2>Agregar persona</h2>
        <input placeholder="Nombre completo" value={nombre} onChange={(event) => setNombre(event.target.value)} required aria-label="Nombre" />
        <input type="email" placeholder="Correo" value={correo} onChange={(event) => setCorreo(event.target.value)} required aria-label="Correo" />
        <select value={rol} onChange={(event) => setRol(event.target.value as StaffRole)} aria-label="Rol">
          {STAFF_ROLES.map((value) => (
            <option key={value} value={value}>
              {ROLE_LABELS[value]}
            </option>
          ))}
        </select>
        <button type="submit" className="button" disabled={sending}>
          {sending ? 'Creando…' : 'Crear'}
        </button>
      </form>

      <div className="card table-card">
        <DataTable
          empty="Cargando…"
          rows={staff ?? []}
          rowKey={(member) => member.id}
          initialSort={{ column: 'nombre', direction: 'asc' }}
          columns={[
            { key: 'nombre', header: 'Nombre', className: 'nowrap', sortValue: (member) => member.nombre, render: (member) => <strong>{member.nombre}</strong> },
            { key: 'correo', header: 'Correo (usuario)', sortValue: (member) => member.correo, render: (member) => member.correo ?? '—' },
            { key: 'rol', header: 'Rol', className: 'nowrap', sortValue: (member) => ROLE_LABELS[member.rol], render: (member) => ROLE_LABELS[member.rol] },
            {
              key: 'telefono',
              header: 'WhatsApp',
              className: 'nowrap',
              sortValue: (member) => member.telefono,
              render: (member) => (member.telefono ? formatPhone(member.telefono) : <span className="muted">Sin registrar</span>),
            },
            {
              key: 'carga',
              header: 'Alumnos y horarios',
              className: 'nowrap',
              sortValue: (member) => (member.rol === 'trainer' ? member.alumnos : null),
              render: (member) =>
                member.rol === 'trainer' ? (
                  <>
                    {member.alumnos} {member.alumnos === 1 ? 'alumno' : 'alumnos'} ·{' '}
                    {member.horasPublicadas === 0 ? <span className="badge warning">Sin horarios</span> : `${member.horasPublicadas} h`}
                  </>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            {
              key: 'activo',
              header: 'Estado',
              sortValue: (member) => (member.activo ? 0 : 1),
              render: (member) => <span className={member.activo ? 'badge ok' : 'badge danger'}>{member.activo ? 'Activo' : 'Desactivado'}</span>,
            },
            {
              key: 'acciones',
              header: '',
              className: 'actions-cell',
              render: (member) => (
                <span className="row-actions">
                  <IconButton icon="edit" label="Editar datos y rol" onClick={() => setEditing(member)} />
                  {member.id !== profile.id && (
                    <>
                      <IconButton icon="key" label="Restablecer clave" onClick={() => setResetting(member)} />
                      <IconButton
                        icon="power"
                        label={member.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
                        danger={member.activo}
                        onClick={() => setChangingStatus(member)}
                      />
                    </>
                  )}
                </span>
              ),
            },
          ]}
        />
      </div>

      {editing && (
        <EditStaffDialog
          member={editing}
          isSelf={editing.id === profile.id}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}

      {resetting && (
        <ConfirmDialog
          title="Restablecer clave"
          message={`Se genera una clave temporal para ${resetting.nombre}. Su clave actual deja de funcionar y deberá crear una propia al entrar.`}
          confirmLabel="Generar clave temporal"
          onCancel={() => setResetting(undefined)}
          onConfirm={() => void resetPassword(resetting)}
        />
      )}

      {changingStatus && (
        <ConfirmDialog
          title={changingStatus.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
          message={
            changingStatus.activo
              ? `${changingStatus.nombre} no podrá entrar a la web. Si es trainer y tiene alumnos, primero hay que reasignarlos.`
              : `${changingStatus.nombre} podrá volver a entrar a la web con su clave actual.`
          }
          confirmLabel={changingStatus.activo ? 'Desactivar' : 'Activar'}
          danger={changingStatus.activo}
          onCancel={() => setChangingStatus(undefined)}
          onConfirm={() => void changeStatus(changingStatus)}
        />
      )}

      {access && <TemporaryPassword {...access} onClose={() => setAccess(undefined)} />}
    </section>
  );
}

interface EditStaffDialogProps {
  member: StaffRow;
  /** El admin se edita a sí mismo: no puede cambiarse el rol. */
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** Nombre, correo (usuario para entrar), rol y WhatsApp. Las reglas del rol las aplica la base de datos. */
function EditStaffDialog({ member, isSelf, onClose, onSaved }: EditStaffDialogProps) {
  const [nombre, setNombre] = useState(member.nombre);
  const [correo, setCorreo] = useState(member.correo ?? '');
  const [rol, setRol] = useState<StaffRole>(member.rol as StaffRole);
  const [telefono, setTelefono] = useState(formatPhoneInput(member.telefono ?? ''));
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const phone = telefono.trim() === '' ? null : normalizePhone(telefono);
    if (phone === undefined) {
      toast.error(INVALID_PHONE_MESSAGE);
      return;
    }
    setSaving(true);
    try {
      await invoke('editar-personal', { personaId: member.id, nombre, correo, rol, telefono: phone });
      toast.success(`Datos de ${nombre.trim().split(' ')[0]} guardados.`);
      onSaved();
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const emailChanged = correo.trim().toLowerCase() !== (member.correo ?? '').toLowerCase();

  return (
    <Dialog
      title={`Editar a ${member.nombre}`}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="edit-staff" className="button" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="edit-staff" className="form-card" onSubmit={(event) => void save(event)}>
        <label className="field">
          <span>Nombre completo</span>
          <input value={nombre} onChange={(event) => setNombre(event.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Correo (usuario para entrar)</span>
          <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} required />
          {emailChanged && <small className="muted">Desde ahora entra con este correo y su misma clave.</small>}
        </label>
        <label className="field">
          <span>Rol</span>
          <select value={rol} onChange={(event) => setRol(event.target.value as StaffRole)} disabled={isSelf}>
            {STAFF_ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </select>
          {isSelf ? (
            <small className="muted">No puedes cambiarte el rol a ti mismo.</small>
          ) : (
            member.rol === 'trainer' &&
            rol !== 'trainer' && (
              <small className="muted">
                {member.alumnos > 0
                  ? `Tiene ${member.alumnos} ${member.alumnos === 1 ? 'alumno' : 'alumnos'}: reasígnalos antes de cambiarle el rol.`
                  : 'Deja de atender alumnos y se borran sus horarios publicados.'}
              </small>
            )
          )}
        </label>
        <label className="field">
          <span>WhatsApp</span>
          <input
            type="tel"
            value={telefono}
            maxLength={PHONE_INPUT_MAX_LENGTH}
            onChange={(event) => setTelefono(formatPhoneInput(event.target.value))}
            placeholder="+56 9 1234 5678"
          />
        </label>
      </form>
    </Dialog>
  );
}
