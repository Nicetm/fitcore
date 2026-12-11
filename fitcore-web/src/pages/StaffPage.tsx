import { formatPhone, formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/Dialog';
import { PageHeader } from '../components/PageHeader';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { StaffMember } from '../lib/types';

/** Persona del personal con su WhatsApp, el que usan sus alumnos para escribirle desde la app. */
type StaffRow = StaffMember & { telefono: string | null };

type StaffRole = 'trainer' | 'admin';

const ROLE_LABELS: Record<StaffRole, string> = { trainer: 'Personal trainer', admin: 'Administrador' };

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
      .in('rol', ['admin', 'trainer'])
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
      <PageHeader title="Personal" subtitle="Administradores y personal trainers con acceso a esta web." />

      <form className="card inline-form" onSubmit={(event) => void submit(event)}>
        <h2>Agregar persona</h2>
        <input placeholder="Nombre completo" value={nombre} onChange={(event) => setNombre(event.target.value)} required aria-label="Nombre" />
        <input type="email" placeholder="Correo" value={correo} onChange={(event) => setCorreo(event.target.value)} required aria-label="Correo" />
        <select value={rol} onChange={(event) => setRol(event.target.value as StaffRole)} aria-label="Rol">
          {(Object.keys(ROLE_LABELS) as StaffRole[]).map((value) => (
            <option key={value} value={value}>
              {ROLE_LABELS[value]}
            </option>
          ))}
        </select>
        <button type="submit" className="button" disabled={sending}>
          {sending ? 'Creando…' : 'Crear'}
        </button>
      </form>

      {staff && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Rol</th>
                <th>WhatsApp</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((member) => (
                <tr key={member.id}>
                  <td>{member.nombre}</td>
                  <td>{ROLE_LABELS[member.rol as StaffRole]}</td>
                  <td>
                    <PhoneCell member={member} onSaved={reload} />
                  </td>
                  <td>
                    <span className="phone-cell">
                      <span className={member.activo ? 'badge ok' : 'badge danger'}>{member.activo ? 'Activo' : 'Desactivado'}</span>
                      {member.id !== profile.id && (
                        <button type="button" className={member.activo ? 'link muted-link' : 'link'} onClick={() => setChangingStatus(member)}>
                          {member.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
        <button type="button" className="link" onClick={() => setEditing(true)}>
          Editar
        </button>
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
      <button type="submit" className="link" disabled={saving}>
        Guardar
      </button>
      <button type="button" className="link muted-link" onClick={() => setEditing(false)}>
        Cancelar
      </button>
    </form>
  );
}
