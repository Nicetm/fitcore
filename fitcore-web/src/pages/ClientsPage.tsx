import { membershipStatus, PLAN_LABELS } from '@fitcore/shared/membership';
import { formatRut, normalizeRut } from '@fitcore/shared/rut';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { ClientRow } from '../lib/types';

type Filter = 'todos' | 'por-vencer' | 'vencida';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'por-vencer', label: 'Por vencer' },
  { value: 'vencida', label: 'Vencidos' },
];

function matches(client: ClientRow, query: string): boolean {
  if (!query) return true;
  const rut = normalizeRut(query);
  if (rut) return client.rut === rut;
  const text = query.toLowerCase();
  return client.nombre.toLowerCase().includes(text) || client.rut.replace('-', '').startsWith(text.replace(/[.-]/g, ''));
}

export function ClientsPage() {
  const profile = useProfile();
  const navigate = useNavigate();
  const [clients, setClients] = useState<ClientRow[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const toast = useToast();

  useEffect(() => {
    supabase
      .from('vista_clientes')
      .select('*')
      .order('nombre')
      .returns<ClientRow[]>()
      .then(({ data, error: loadError }) => {
        if (!loadError) {
          setClients(data);
          return;
        }
        setLoadFailed(true);
        toast.error(errorMessage(loadError));
      });
  }, [toast]);

  const visible = useMemo(
    () =>
      (clients ?? []).filter((client) => {
        const kind = membershipStatus(client.vence).kind;
        const byStatus = filter === 'todos' || kind === filter || (filter === 'vencida' && kind === 'sin-membresia');
        return byStatus && matches(client, query.trim());
      }),
    [clients, filter, query],
  );

  const counts = useMemo(() => {
    const kinds = (clients ?? []).map((client) => membershipStatus(client.vence).kind);
    return { porVencer: kinds.filter((kind) => kind === 'por-vencer').length, vencidos: kinds.filter((kind) => kind === 'vencida').length };
  }, [clients]);

  return (
    <section>
      <PageHeader
        title={profile.rol === 'trainer' ? 'Mis alumnos' : 'Clientes'}
        subtitle={clients && `${clients.length} en total · ${counts.porVencer} por vencer · ${counts.vencidos} vencidos`}
        actions={
          <Link to="/clientes/nuevo" className="button with-icon">
            <Icon name="plus" />
            Nuevo cliente
          </Link>
        }
      />

      <div className="toolbar">
        <input className="search" placeholder="Buscar por nombre o RUT" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="segmented">
          {FILTERS.map(({ value, label }) => (
            <button key={value} type="button" className={filter === value ? 'is-on' : ''} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {!clients && <p className="muted">{loadFailed ? 'No se pudo cargar la lista.' : 'Cargando…'}</p>}
      {clients && visible.length === 0 && <p className="muted">{clients.length === 0 ? 'Aún no hay clientes. Crea el primero.' : 'Ningún cliente coincide.'}</p>}

      {visible.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>RUT</th>
                {profile.rol === 'admin' && <th>Trainer</th>}
                <th>Plan</th>
                <th>Membresía</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((client) => (
                <tr key={client.id} onClick={() => navigate(`/clientes/${client.id}`)}>
                  <td>
                    {client.nombre}
                    {!client.activo && <span className="badge danger badge-inline">Desactivado</span>}
                  </td>
                  <td>{formatRut(client.rut)}</td>
                  {profile.rol === 'admin' && <td>{client.trainer_nombre ?? '—'}</td>}
                  <td>{client.plan ? PLAN_LABELS[client.plan] : '—'}</td>
                  <td>
                    <MembershipBadge lastDay={client.vence} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
