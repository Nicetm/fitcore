import { formatPhone, formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTable } from '../components/DataTable';
import { ConfirmDialog } from '../components/Dialog';
import { IconButton } from '../components/IconButton';
import { PageHeader } from '../components/PageHeader';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { ROLE_LABELS, type Role, type StaffMember } from '../lib/types';

/** Persona del personal con su WhatsApp, el que usan sus alumnos para escribirle desde la app. */
type StaffRow = StaffMember & { telefono: string | null };

type StaffRole = Exclude<Role, 'cliente'>;

const STAFF_ROLES: StaffRole[] = ['trainer', 'recepcion', 'admin'];

interface Created {
  correo: string;
  claveTemporal: string;
}

/** Personal del gimnasio (solo administradores). */
export function StaffPage() {
  const [staff, setStaff] = useState<StaffRow[]>();
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState<StaffRole>('trainer');
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Created>();
  /** Persona a la que se pide activar o desactivar, a la espera de confirmación. */
  const [changingStatus, setChangingStatus] = useState<StaffRow>();
  const profile = useProfile();
  const toast = useToast();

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

  const reload = useCallback(() => {
    supabase
      .from('perfiles')
      .select('id, nombre, rol, activo, telefono')
      .in('rol', STAFF_ROLES)
      .order('nombre')
      .returns<StaffRow[]>()
      .then(({ data, error: loadError }) => (loadError ? toast.error(errorMessage(loadError)) : setStaff(data)));
  }, [toast]);

  useEffect(reload, [reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      const result = await invoke<Created>('crear-personal', { nombre, correo, rol });
      setCreated(result);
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
              { key: 'nombre', header: 'Nombre', sortValue: (member) => member.nombre, render: (member) => member.nombre },
              { key: 'rol', header: 'Rol', sortValue: (member) => ROLE_LABELS[member.rol], render: (member) => ROLE_LABELS[member.rol] },
              { key: 'telefono', header: 'WhatsApp', sortValue: (member) => member.telefono, render: (member) => <PhoneCell member={member} onSaved={reload} /> },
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
                render: (member) =>
                  member.id !== profile.id && (
                    <span className="row-actions">
                      <IconButton
                        icon="power"
                        label={member.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
                        danger={member.activo}
                        onClick={() => setChangingStatus(member)}
                      />
                    </span>
                  ),
              },
            ]}
          />
      </div>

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

      {created && (
        <TemporaryPassword
          title="Cuenta creada"
          login={created.correo}
          password={created.claveTemporal}
          note="Entra a esta web con su correo y esta clave, y crea una propia al primer ingreso."
          onClose={() => setCreated(undefined)}
        />
      )}
    </section>
  );
}

/** WhatsApp de la persona: los alumnos de un trainer le escriben a este número desde la app. */
function PhoneCell({ member, onSaved }: { member: StaffRow; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(formatPhoneInput(member.telefono ?? ''));
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const phone = value.trim() === '' ? null : normalizePhone(value);
    if (phone === undefined) {
      toast.error(INVALID_PHONE_MESSAGE);
      return;
    }
    setSaving(true);
    const { error } = await supabase.rpc('actualizar_telefono_personal', { p_persona: member.id, p_telefono: phone });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(phone ? `WhatsApp de ${member.nombre} guardado.` : `Se quitó el WhatsApp de ${member.nombre}.`);
    setEditing(false);
    onSaved();
  };

  if (!editing) {
    return (
      <span className="phone-cell">
        {member.telefono ? formatPhone(member.telefono) : <span className="muted">Sin registrar</span>}
        <IconButton icon="edit" label="Editar WhatsApp" onClick={() => setEditing(true)} />
      </span>
    );
  }

  return (
    <form className="phone-cell" onSubmit={(event) => void save(event)}>
      <input
        type="tel"
        value={value}
        maxLength={PHONE_INPUT_MAX_LENGTH}
        onChange={(event) => setValue(formatPhoneInput(event.target.value))}
        placeholder="+56 9 1234 5678"
        aria-label={`WhatsApp de ${member.nombre}`}
        autoFocus
      />
      <IconButton type="submit" icon="check" label="Guardar" disabled={saving} />
      <IconButton icon="close" label="Cancelar" onClick={() => setEditing(false)} />
    </form>
  );
}
