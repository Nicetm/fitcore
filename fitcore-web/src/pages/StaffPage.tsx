import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import type { StaffMember } from '../lib/types';

type StaffRole = 'trainer' | 'admin';

const ROLE_LABELS: Record<StaffRole, string> = { trainer: 'Personal trainer', admin: 'Administrador' };

interface Created {
  correo: string;
  claveTemporal: string;
}

/** Personal del gimnasio (solo administradores). */
export function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>();
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState<StaffRole>('trainer');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Created>();

  const reload = useCallback(() => {
    supabase
      .from('perfiles')
      .select('id, nombre, rol, activo')
      .in('rol', ['admin', 'trainer'])
      .order('nombre')
      .returns<StaffMember[]>()
      .then(({ data, error: loadError }) => (loadError ? setError(errorMessage(loadError)) : setStaff(data)));
  }, []);

  useEffect(reload, [reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const result = await invoke<Created>('crear-personal', { nombre, correo, rol });
      setCreated(result);
      setNombre('');
      setCorreo('');
      reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <header className="page-header">
        <h1>Personal</h1>
      </header>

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
      {error && <p className="error">{error}</p>}

      {staff && (
        <table className="table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Rol</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member.id}>
                <td>{member.nombre}</td>
                <td>{ROLE_LABELS[member.rol as StaffRole]}</td>
                <td>{member.activo ? 'Activo' : 'Inactivo'}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
